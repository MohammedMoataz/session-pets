#!/usr/bin/env python3
"""Print the window in front whenever it changes (X11), one JSON line each:
{"wid": 12345, "pid": 678, "title": "..."}.

The app uses it to fade the pet of the terminal you are looking at. A tab switch in
GNOME Terminal changes the window's title, so that counts as a change too.
Polls twice a second through libX11 (shared with focus.py); exits when the app goes away.
"""
import json
import re
import sys
import time

from focus import atom, prop, root  # noqa: F401  (opens the display)


def main():
    last = None
    while True:
        wins = prop(root, "_NET_ACTIVE_WINDOW", "num")
        wid = wins[0] if wins else 0
        now = {"wid": wid, "pid": 0, "title": ""}
        if wid:
            from focus import title
            now["pid"] = (prop(wid, "_NET_WM_PID", "num") or [0])[0]
            # Claude Code animates a spinner in front of the title while it works: leave it out
            now["title"] = re.sub(r"^[^\w]+", "", title(wid))
        if now != last:
            try:
                print(json.dumps(now), flush=True)
            except BrokenPipeError:
                return
            last = now
        time.sleep(0.5)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
