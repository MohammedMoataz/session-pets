# Session pets

A floating desktop character for every running Claude Code session. Each session gets one: a stick figure, a ball,
a toy, a reef creature, a monster, a car or a critter. It shows what the session is doing (thinking, working, needs you,
done, dozing), lets you Allow or Deny a permission from its bubble, and jumps to the session's terminal when you
click it.

Everything runs on your own machine. Nothing is sent anywhere unless you turn on phone alerts and give them a topic.

## What you need

- Ubuntu (or another Linux) with GNOME on **X11**. Wayland runs through XWayland and is untested.
- [Claude Code](https://claude.com/claude-code)
- Node.js 20 or newer, npm, python3
- `jq` (optional, for the context gauge): `sudo apt install jq`

## Install

```bash
git clone <this repo> session-pets
cd session-pets
./install.sh
```

The installer:

1. runs `npm install` in `app/` (it downloads Electron)
2. copies the hook script to `~/.claude/pets/report.py`
3. adds the pets hooks to `~/.claude/settings.json`, after saving a backup next to it
4. adds a login entry so the pets start when you log in
5. starts the app

Then open a **new** Claude Code session and its pet appears. Sessions that were already open need a restart.

You can run `./install.sh` again at any time, for example after `git pull`. To remove everything, run
`./install.sh --uninstall`. That removes the hooks and the login entry. Your characters stay in `~/.claude/pets`.

## The hub: characters, board and your days

```bash
cd app && npm run hub
```

Then open http://localhost:4777. The page has three parts:

- **Characters:** one tab per family. You can edit colours, hats, faces and patterns, add new characters,
  take some out of the random pool, or add an image character with one picture per pose. Each change is saved
  to `~/.claude/pets/characters.json` straight away, and the pets on your desktop update at once.
- **Board:** a small to-do board for ideas and bugs, saved in `~/.claude/pets/hub/backlog.json`.
- **Your days:** time spent working and waiting per session over the last two weeks. The app counts this while it runs.

The hub listens on `127.0.0.1` only. To use another port, run `PORT=5000 npm run hub`.

## Optional extras

- **Context gauge and usage-limit warnings:** paste `hooks/statusline-snippet.sh` near the top of your Claude Code
  status line script, after the line that reads the input (`input=$(cat)`).
- **Phone alerts:** tray icon → Phone alerts… → Make my phone link, then scan the QR code with your phone's camera
  (the [ntfy](https://ntfy.sh) app subscribes by itself on Android; on iPhone paste the topic name into the app).
- **Sandbox:** Electron's sandbox needs a one-time fix, explained in `app/README.md` under Notes.

## Run it by hand

```bash
cd app
./start.sh          # in the background
npm start           # in this terminal
npm run demo        # fake sessions for a minute, to see every state
```

## How it is put together

| Path | What it is |
|---|---|
| `app/` | The Electron app: one small always-on-top window per session (`main.js`, `pet.*`). `robots.js` draws every character. See `app/README.md` for all features. |
| `hooks/report.py` | The Claude Code hook. It writes each session's state to `~/.claude/pets/status/`. |
| `hooks/hooks.json` | The hook entries that `install.sh` adds to `~/.claude/settings.json`. |
| `hooks/settings.js` | Adds those entries to `settings.json` or removes them, leaving other settings as they are. |
| `hub/server.js` | The local hub: serves `page.html` and stores its data in local files. |
| `hub/runtime.js` | Stands in for the claude.ai artifact runtime when the page runs locally. |
| `page.html` | The hub page. The same file can be published as a claude.ai artifact (`python3 build.py` makes `index.html`). |

## Contributing

To make a new character family, add it to `SETS` in `app/robots.js` and give it a button in `page.html`. Please draw
original characters only, not characters from films, games or cartoons.

`node app/test-state.js` runs the tests for the session-state rules.
