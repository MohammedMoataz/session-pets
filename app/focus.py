#!/usr/bin/env python3
"""Bring a Claude Code session's terminal to the front (X11).

Usage: focus.py <claude pid> <session name>
       focus.py --window <X window id>   (raise one of the app's own windows, e.g. the answer window)

Finds the window owned by one of the session's ancestor processes (GNOME Terminal,
VS Code, ...). When that window holds several tabs, picks the tab whose title shows the
session's name (Claude Code puts it there): GNOME Terminal tabs are switched over D-Bus.
Then asks the window manager to activate the window. Exit code 0 when a window was raised.
Uses only libX11 through ctypes, so it needs neither wmctrl nor xdotool.
"""
import ctypes
import ctypes.util
import os
import subprocess
import sys
import time

xlib = ctypes.cdll.LoadLibrary(ctypes.util.find_library("X11") or "libX11.so.6")
Window = Atom = ctypes.c_ulong
xlib.XOpenDisplay.restype = ctypes.c_void_p
xlib.XOpenDisplay.argtypes = [ctypes.c_char_p]
xlib.XDefaultRootWindow.restype = Window
xlib.XDefaultRootWindow.argtypes = [ctypes.c_void_p]
xlib.XInternAtom.restype = Atom
xlib.XInternAtom.argtypes = [ctypes.c_void_p, ctypes.c_char_p, ctypes.c_int]
xlib.XGetWindowProperty.argtypes = [
    ctypes.c_void_p, Window, Atom, ctypes.c_long, ctypes.c_long, ctypes.c_int, Atom,
    ctypes.POINTER(Atom), ctypes.POINTER(ctypes.c_int), ctypes.POINTER(ctypes.c_ulong),
    ctypes.POINTER(ctypes.c_ulong), ctypes.POINTER(ctypes.c_void_p)]
xlib.XFree.argtypes = [ctypes.c_void_p]
xlib.XSendEvent.argtypes = [ctypes.c_void_p, Window, ctypes.c_int, ctypes.c_long, ctypes.c_void_p]
xlib.XFlush.argtypes = [ctypes.c_void_p]
xlib.XCloseDisplay.argtypes = [ctypes.c_void_p]


class ClientMessage(ctypes.Structure):
    _fields_ = [("type", ctypes.c_int), ("serial", ctypes.c_ulong), ("send_event", ctypes.c_int),
                ("display", ctypes.c_void_p), ("window", Window), ("message_type", Atom),
                ("format", ctypes.c_int), ("l", ctypes.c_long * 5), ("pad", ctypes.c_long * 12)]


dpy = xlib.XOpenDisplay(None)
if not dpy:
    sys.exit(2)
root = xlib.XDefaultRootWindow(dpy)
atom = lambda name: xlib.XInternAtom(dpy, name.encode(), 0)


def prop(win, name, kind):
    """A window property: a list of numbers (kind "num") or a string (kind "str")."""
    actual, fmt = Atom(), ctypes.c_int()
    n, after, data = ctypes.c_ulong(), ctypes.c_ulong(), ctypes.c_void_p()
    ok = xlib.XGetWindowProperty(dpy, win, atom(name), 0, 4096, 0, 0, ctypes.byref(actual), ctypes.byref(fmt),
                                 ctypes.byref(n), ctypes.byref(after), ctypes.byref(data))
    if ok != 0 or not data.value:
        return [] if kind == "num" else ""
    try:
        if kind == "num":
            arr = ctypes.cast(data, ctypes.POINTER(ctypes.c_ulong))
            return [arr[i] for i in range(n.value)]
        return ctypes.string_at(data, n.value).decode("utf-8", "replace")
    finally:
        xlib.XFree(data)


def ancestors(pid):
    out = []
    while pid and pid > 1 and len(out) < 30:
        out.append(pid)
        try:
            with open(f"/proc/{pid}/stat") as f:
                pid = int(f.read().rsplit(")", 1)[1].split()[1])
        except (OSError, ValueError, IndexError):
            break
    return out


def title(win):
    return prop(win, "_NET_WM_NAME", "str") or prop(win, "WM_NAME", "str")


def activate(win):
    ev = ClientMessage()
    ev.type = 33  # ClientMessage
    ev.send_event = 1
    ev.display = dpy
    ev.window = win
    ev.message_type = atom("_NET_ACTIVE_WINDOW")
    ev.format = 32
    ev.l[0] = 2  # the request comes from a pager-like tool, so the window manager honours it
    ev.l[1] = 0
    mask = (1 << 20) | (1 << 19)  # SubstructureRedirect | SubstructureNotify
    xlib.XSendEvent(dpy, root, 0, mask, ctypes.byref(ev))
    xlib.XFlush(dpy)


def terminal_tab(windows, name):
    """Switch GNOME Terminal tabs until a window's title shows the name; restore if none does."""
    try:
        listing = subprocess.run(["gdbus", "introspect", "--session", "--dest", "org.gnome.Terminal",
                                  "--object-path", "/org/gnome/Terminal/window"], capture_output=True, text=True, timeout=2).stdout
    except (OSError, subprocess.TimeoutExpired):
        return None
    paths = ["/org/gnome/Terminal/window/" + line.split()[1] for line in listing.splitlines() if line.strip().startswith("node ") and line.split()[1].isdigit()]

    def call(path, *args):
        return subprocess.run(["gdbus", "call", "--session", "--dest", "org.gnome.Terminal", "--object-path", path,
                               "--method", *args], capture_output=True, text=True, timeout=2)

    for path in paths:
        state = call(path, "org.gtk.Actions.Describe", "active-tab").stdout
        try:
            original = int(state.split("<")[1].split(">")[0])
        except (IndexError, ValueError):
            continue
        last = None
        for i in range(24):
            call(path, "org.gtk.Actions.SetState", "active-tab", f"<{i}>", "{}")
            time.sleep(0.07)
            now = call(path, "org.gtk.Actions.Describe", "active-tab").stdout
            if now == last and i > original:
                break  # no tab with this number: this window is done
            last = now
            for win in windows:
                if name in title(win):
                    return win
        call(path, "org.gtk.Actions.SetState", "active-tab", f"<{original}>", "{}")
    return None


def main():
    if sys.argv[1] == "--window":
        activate(int(sys.argv[2], 0))
        return 0
    pid = int(sys.argv[1])
    name = sys.argv[2] if len(sys.argv) > 2 else ""
    chain = ancestors(pid)
    owned = []
    for win in prop(root, "_NET_CLIENT_LIST", "num"):
        wpid = (prop(win, "_NET_WM_PID", "num") or [0])[0]
        if wpid in chain:
            owned.append((chain.index(wpid), win))
    if not owned:
        return 1
    owned.sort()
    windows = [w for _, w in owned]
    target = next((w for w in windows if name and name in title(w)), None)
    if target is None and name:
        cls = prop(windows[0], "WM_CLASS", "str").lower()
        if "terminal" in cls:
            target = terminal_tab(windows, name)
    activate(target or windows[0])
    return 0


if __name__ == "__main__":
    try:
        code = main()
    except Exception:
        code = 3
    xlib.XCloseDisplay(dpy)
    sys.exit(code)
