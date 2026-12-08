#!/usr/bin/env bash
# Set up the session pets on this machine.
#   ./install.sh              install (safe to run again, for example after a git pull)
#   ./install.sh --uninstall  remove the hooks and the login entry (keeps ~/.claude/pets and this folder)
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"
REPO=$(pwd)
PETS="$HOME/.claude/pets"
AUTOSTART="${XDG_CONFIG_HOME:-$HOME/.config}/autostart/session-pets.desktop"

# The running app's main process: an electron started from this repo's app folder (its helpers have --type=).
app_pid() {
  pgrep -af "$REPO/app/node_modules/electron/dist/electron" | grep -v -- '--type=' | awk '{print $1}' | head -1 || true
}

if [ "${1:-}" = "--uninstall" ]; then
  node hooks/settings.js uninstall
  rm -f "$AUTOSTART" && echo "login: removed $AUTOSTART"
  pid=$(app_pid)
  [ -n "$pid" ] && kill "$pid" && echo "app: stopped"
  echo "Done. Your characters and day counts stay in $PETS; delete that folder to remove them too."
  exit 0
fi

need() { command -v "$1" >/dev/null || { echo "Please install $1 first ($2)."; exit 1; }; }
need node "Node.js 20 or newer"
need npm "comes with Node.js"
need python3 "for the Claude Code hooks"
major=$(node -p 'process.versions.node.split(".")[0]')
[ "$major" -ge 20 ] || { echo "Node.js $major is too old; please use 20 or newer."; exit 1; }
command -v jq >/dev/null || echo "note: jq is missing; the context gauge on the pets needs it (sudo apt install jq)."

echo "== app: npm install"
(cd app && npm install --no-fund --no-audit)

echo "== hooks: $PETS/report.py"
mkdir -p "$PETS"
if [ -f "$PETS/report.py" ] && ! cmp -s hooks/report.py "$PETS/report.py"; then
  cp "$PETS/report.py" "$PETS/report.py.bak-$(date +%Y%m%d-%H%M%S)"
fi
cp hooks/report.py "$PETS/report.py"
node hooks/settings.js install

echo "== login: start the pets when you log in"
mkdir -p "$(dirname "$AUTOSTART")"
cat > "$AUTOSTART" <<EOF
[Desktop Entry]
Type=Application
Name=Session pets
Comment=A floating character for each running Claude Code session
Exec=$REPO/app/start.sh
Terminal=false
X-GNOME-Autostart-enabled=true
X-GNOME-Autostart-Delay=5
EOF

echo "== starting the app"
pid=$(app_pid)
[ -n "$pid" ] && kill "$pid" && sleep 1
./app/start.sh

cat <<EOF

Session pets are installed.
  - Start a new Claude Code session: a pet appears for it (sessions already open need a restart).
  - Characters, board and your days:  cd app && npm run hub   then open http://localhost:4777
  - Context gauge and usage limits (optional): add hooks/statusline-snippet.sh to your status line script.
  - Remove:  ./install.sh --uninstall
EOF
