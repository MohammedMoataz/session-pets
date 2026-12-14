#!/usr/bin/env bash
# The "New Claude session" dock icon runs this. When the pets are already running, the running copy gets the
# request and this one exits at once; otherwise it starts the pets, which then open the window.
#   new-session.sh --new-session              the New Claude session window
#   new-session.sh --new-session-in=<folder>  start a session in that folder and open it in a terminal
cd "$(dirname "$(readlink -f "$0")")"
helper=node_modules/electron/dist/chrome-sandbox
flags=(--no-sandbox)
if [ "$(stat -c '%u %a' "$helper" 2>/dev/null)" = "0 4755" ]; then flags=(); fi
if [ "$XDG_SESSION_TYPE" = "wayland" ] && [ -n "$DISPLAY" ]; then flags+=(--ozone-platform=x11); fi
setsid nohup ./node_modules/electron/dist/electron . "${flags[@]}" "$@" >> "${XDG_STATE_HOME:-$HOME/.local/state}/session-pets.log" 2>&1 < /dev/null &
