#!/usr/bin/env bash
# Start the session pets in the background (only one copy ever runs). With --fg, in this terminal.
#
# Electron's sandbox needs its helper to be owned by root with the setuid bit. Ubuntu leaves it
# owned by you, so until that is fixed the app starts with --no-sandbox. Fix it once with:
#   sudo chown root:root node_modules/electron/dist/chrome-sandbox && sudo chmod 4755 node_modules/electron/dist/chrome-sandbox
# and the next start uses the sandbox by itself. (npm install puts the old file back.)
cd "$(dirname "$(readlink -f "$0")")"
helper=node_modules/electron/dist/chrome-sandbox
flags=(--no-sandbox)
if [ "$(stat -c '%u %a' "$helper" 2>/dev/null)" = "0 4755" ]; then flags=(); fi
# On a Wayland session, run through XWayland: floating, click-through windows and the
# window-in-front watcher need X11. Jumping to a terminal then only switches its GNOME
# Terminal tab (raising native Wayland windows from outside is not allowed).
if [ "$XDG_SESSION_TYPE" = "wayland" ] && [ -n "$DISPLAY" ]; then flags+=(--ozone-platform=x11); fi
if [ "$1" = "--fg" ]; then
  exec ./node_modules/electron/dist/electron . "${flags[@]}"
fi
setsid nohup ./node_modules/electron/dist/electron . "${flags[@]}" > "${XDG_STATE_HOME:-$HOME/.local/state}/session-pets.log" 2>&1 < /dev/null &
