# Session pets

A floating robot for every running Claude Code session: exactly one per running interactive session,
labelled with the session's name (as in its terminal tab).

- **Which pets exist, their names and their state** come from Claude Code's own session registry,
  `~/.claude/sessions/<pid>.json` (name, and status busy / idle / waiting, the same data the tab header uses).
  Background routine sessions (`kind: "bg"`) get no pet. The rules are in `state.js`; run `node test-state.js`.

- **Hooks** in `~/.claude/settings.json` run `~/.claude/pets/report.py <state>`, which writes
  `~/.claude/pets/status/<session_id>.json` (and deletes it when the session ends).
- **This app** watches that folder and keeps one small always-on-top window per session, plus a smaller one per subagent.

| State | When | The pet |
|---|---|---|
| Ready | session started | breathes, blinks, grey light |
| Thinking | you sent a prompt, or a tool finished | sways, looks up, blue light |
| Working | a tool is running | hops with a gear, bubble shows the tool and what it does |
| Needs you | permission prompt, a question, a plan to approve | jumps and waves, pink light, chime |
| Done | Claude stopped, your turn | happy eyes, mint light, time since |
| No change for N min | busy but no hook event for 10 minutes | droops, sweat drop, orange light |

Each session gets a random robot from the roster and keeps it until the session ends (two live sessions share
a look only when the pool runs out). Drag a pet to move it (remembered per project), click it to poke it,
click it to open its terminal, right-click for its menu (robot, accessory, hide, corner) and the app settings.

## More from a pet

- **Click a robot** to bring its terminal to the front, on the right GNOME Terminal tab (`focus.py`, plain X11).
- **Allow / Deny in the bubble.** On a PermissionRequest, `report.py` writes `~/.claude/pets/asks/<id>.json` and waits
  for `~/.claude/pets/answers/<id>.json`. The terminal shows its own dialog at the same time; whichever you answer
  first wins. Which permissions the pets offer: `~/.claude/pets/approve.json` (`all`, `bash` or `off`, set from the menu).
- **Task ring:** "3/7" beside the robot, from TaskCreate / TaskUpdate (or TodoWrite).
- **Reactions:** a test command that passes makes the robot cheer; one that fails makes it wince.
- **Tidying up:** a broom while the context is compacted (PreCompact / PostCompact).
- **Dozing:** after 20 minutes in Done or Ready.
- **Quiet mode:** smaller pets, no chime, bubbles only when needed. Automatic while an app uses the microphone or a
  full-screen window is in front; Super+Alt+Q forces it.
- **Tray icon** with every setting; **Super+Alt+P** shows all pets in front.
- **Many sessions:** past five, resting ones fold into one stack with a count (`group.html`).
- **Per project:** right-click → always use this robot, and an accessory; saved in `~/.claude/pets/projects.json`.
- **Stick figures and balls (the built-in set):** `kind: "stick"` (hat or hair, face, outlined or filled head, scarf,
- **Toys** (`kind: "toy"`): 8 original toy-box characters (teddy bear, tin soldier, rubber duck, jack-in-the-box, wind-up robot, rag doll, spinning top, letter block), drawn by `toySvg` in robots.js. Each has a main, second and trim colour and a choice of button, big or dot eyes; the block shows the first letter of its name. Generic toys only: no film characters. On the hub page the characters sit in one tab per family (All, Stick figures, Balls, Toys, Reef, Monsters, Cars, plus Robots, Teammates or Pictures when any exist).
- **Reef, Monsters and Cars** (`kind: "reef" | "monster" | "car"`): three more original sets drawn by the same `toySvg` (see `SETS` in robots.js): pufferfish, seahorse and octopus (they float); shaggy horned monster, three-eyed blob, tiny big-ears; roadster, camper van and dump truck seen from the front with headlight eyes and no arms (they rev while working). Made in place of film characters, which are not drawn.
  tie, cape or satchel, build, line weight; colours `ink`, `headc`, `hc` hat, `xc` extra) and `kind: "ball"` (pattern,
  eyes, hat, arms and feet, size `bs`; colours `c1` ball, `c2` pattern, `c3` limbs, `hc` hat). They use the same pose
  classes as teammates, so they type, wave, think and cheer; balls squash and bounce. Stick figures are drawn at
  full size, twice as tall as a normal ball (`BALL_R` 23.5, a 1:2 ratio), with a halo that keeps thin lines visible on any
  background. Pets are drawn at 100×108 (subagents 56×61) in `pet.css`.
- **Teammates and robots:** still supported (`kind: "person"` with a `species`, and plain robots), but none are built
  in any more.
- **Image characters:** `kind: "image"`, one picture per pose (Ready, Thinking, Working, Needs you, Done, Dozing) made
  in any drawing, 3D or AI tool; a missing pose falls back to the nearest one. The page stores them as assets and
  "Download for the desktop" saves `session-pets-<id>.json` to ~/Downloads, which the app imports into
  `~/.claude/pets/images/` by itself.
- **Archive:** archived characters (`archived: true`) are kept but never used. With every robot archived, new sessions
  and subagents get teammates at random.
- **Start screen and corner** for new pets: tray or pet menu → New pets start on.
- **Questions:** Claude's question and its options show in the bubble. With one single-choice question, clicking an
  option answers it: `report.py` returns it as `updatedInput.answers` from the PermissionRequest hook (tested; the
  terminal dialog closes). Plans (ExitPlanMode) are never offered on the pet.
- **What it did:** on Stop, the first sentence of Claude's reply (`last_assistant_message`) shows under "Done".
- **Files changed this turn:** a ✎ badge; click it for a menu that opens them in VS Code (`code --goto`).
- **Going in circles:** the same tool call three times in a row, or the same test failing three runs in a row:
  dizzy eyes, "Going in circles?" and one chime.
- **Context gauge:** from 50% context used, a fuel gauge on the left; orange past 80%. **Usage limits:** at 80% of
  the 5-hour or weekly limit an amber dot on the tray icon and a % badge on each pet; at 95% the pets look tired.
  Both come from the status line: `~/.claude/statusline-command.sh` writes `~/.claude/pets/meters/<session>.json`.
- **Already looking:** `active.py` reports the window in front. A pet whose terminal tab is in front fades (named
  sessions match by tab title) and its Done turns to "Seen". Tray → Fade the pet of the terminal in front.
- **Keyboard:** Super+Alt+A opens the oldest waiting permission: Enter allows, D denies, 1–4 answer a question,
  Esc closes it and leaves it to the terminal (`askwin.html`).
- **Sound:** tray → When a session needs you: the same chime, each session's own three-note tune, or its name
  spoken (`spd-say`). Mute and quiet mode silence all three.
- **Playful pets (just for fun, tray → Playful pets):** when every session has rested 3 minutes, a few pets come out
  of the bundle and stroll along the bottom of the screen for a couple of minutes (at most every 8–15 minutes), now and
  then sitting down or stretching; two that meet chat with lines built from today's real numbers ("I changed 14 files
  today 😎" / "Show-off. I'm at 2."). When a session finishes, it and a resting pet come out, high-five ✋ and go back.
  Anything happening (a session busy again, the bundle opened, quiet mode) sends them back at once; a pet clicked or
  picked up stops where it is. Only the picture changes (walking uses the Working pose); a session's state never does.
  Each of the three can be switched off; "Play now" starts a stroll (`play.js`).
- **Phone alerts:** tray → Phone alerts… takes an ntfy topic address. When you have been away (GNOME idle time) for
  the chosen minutes and a session waits, one short message goes there ("Run asks to use Bash"; never the command),
  and, unless turned off there, one when a session finishes while you are away ("Run is done"). "Make up a topic
  name" fills in a long random topic.
  Off until you set a topic; skipped in quiet mode.
- **Your day:** the app counts per session the time working and waiting on you, permissions, test runs, subagents
  and files changed into `~/.claude/pets/days/<date>.json` (`stats.js`). Tray → Your day… shows it
  (`report.html`, drawn by `day-report.js`, which the project page uses too). "Sync my days": run
  `node sync-days.js` and write each entry to the page's db collection `days` (document id = date).
- **Wayland:** `start.sh` runs the app through XWayland there, so the pets still float. Not tried; jumping to a
  terminal and the fade need X11 windows.

## Background sessions and starting new ones

- **Background sessions** (`claude --bg`, `kind: "bg"` in `~/.claude/sessions`) get a pet too. Clicking one opens
  it in a GNOME Terminal with `claude attach <id>`, or raises the terminal already attached to it. Right-click:
  Show its recent output (`claude logs`), Stop this session… (`claude stop`), Remove from the list… (`claude rm`);
  the last two ask first.
- **One bundle (the default):** every pet folds into one stack, "All sessions", whose bubble counts them ("12 sessions ·
  3 working", or in red "2 need you"); each stacked character shows its own session's state. Click it and the pets
  spread out beside it in rows, toward the middle of the screen, far enough apart to read (212 × 236 px, closer only
  when they would not fit); their saved spots do not change. Picking one opens it and the rest fold back, as they do
  20 seconds after the mouse was last on any of them, or when the bundle is clicked again. Super+Alt+P opens it.
  Tray or the bundle's menu → Keep all pets in one bundle turns it off: then, past five, only resting sessions fold
  (clicking that group opens `claude agents` when they are background sessions).
- **Bubbles fit their window:** the summary under a bubble shows 2 lines, up to 5 under the mouse, and fewer when the
  window has no room, so the state line is never cut off.
- **Hover card:** rest the mouse on a pet for a moment: its name in the project colour, state and how long, what it
  is doing, its folder, and Open / Output / Stop buttons.
- **Project colours:** each project's name tag gets a colour (right-click → Colour for …, or automatic).
- **Needs you:** a desktop notification with an Open button (tray → Desktop notification when a session needs
  you); image characters glow red. **Super+Alt+N** opens the session that has waited longest.
- **Pet size:** tray → Pet size (Small, Normal, Large).
- **Image characters** can also have Tidying memory (compacting) and No change for a while (stale) pictures.
- **New Claude session:** the app writes a dock launcher, `~/.local/share/applications/claude-new-session.desktop`
  (pin it to the dock). Clicking it, tray → New Claude session…, or **Super+Alt+C** opens `launch.html`: a recent
  project (from `~/.claude/history.jsonl` and background jobs) or any folder, an optional first task, and run it in
  the background or open it in a terminal. The launcher's right-click menu starts a session in one of the five most
  recent folders. A folder Claude Code has not trusted yet opens an interactive `claude` there instead, for the
  trust question (background sessions cannot ask it).
- **What got done:** tray → Your day… lists the background sessions that finished that day, by project, with
  Claude's one-line result and buttons for their pull requests (`done.js`, from `~/.claude/jobs/*/state.json`).
  Copy as text puts the list on the clipboard.
- **Login expiry:** once an hour the app asks `claude auth status` (no token is read). From 48 hours before
  `loginExpiresAt`, the tray icon gets the amber dot and a Renew login item (`claude auth login`), plus one
  notification per level per day: urgent in the last 6 hours and after it has expired (`login.js`).

## Subagents

When a session runs subagents (the Agent tool), each one gets a smaller robot in its own window, joined to its
main robot by a cable. A pulse runs along the cable while the subagent works.

- `report.py` writes `~/.claude/pets/agents/<session_id>/<agent_id>.json` on SubagentStart / SubagentStop and on
  every tool call made inside a subagent (those carry `agent_id`). The label is the Agent call's description.
- Drag a small robot anywhere: the cable follows, and it moves along when you drag its main robot. Each slot
  remembers where you last put it for that session (`kidSpots` in the settings file). Right-click it to put it back.
- Up to four small robots per session; more show as "+N" next to the main robot. A finished subagent smiles for
  5 seconds, then leaves.
- The cables are drawn by one click-through window (`wires.html`) created before any pet, so it stays beneath them.

## Robots

`robots.js` draws every robot as an SVG from a spec, and holds the state animations. The same file runs on the
artifact page, where the roster is managed and edited. A spec has:

- **Build:** body (box, egg, barrel, dome, hopper, teardrop), eyes (camera, visor, cyclops, screen, scanner slot,
  porthole), moves on, arms (claws, stubby, floating fins, none), what it wears, expression (eyelids).
- **Shape:** body width and height, head size, eye size, antenna length (percent, see `RANGES`).
- **Finish:** material (painted metal, brushed steel, chrome, plastic), shine, wear from 0 (like new) to 100
  (scrapyard: dirt, scratches, chipped paint, rust streaks), markings (hazard stripes, stripe, belly band), a
  stencil of up to 7 letters, rivets.
- **Colours:** body, trim, frame and joints, eyes and lights.

Wear details are placed by a random generator seeded from the robot's name, so a robot looks the same every time.
Older specs still work: `clean()` fills new fields with defaults (an old `worn: true` becomes wear 55).

- The roster lives in `~/.claude/pets/characters.json`. Edit it on the hub page: run `npm run hub` and open
  http://localhost:4777 (see `../hub/server.js`); every change is written to that file straight away. The same page
  can also run as a claude.ai artifact (db collection `characters`); then say "sync my robots" in Claude Code and
  Claude runs `node sync-roster.js` with it.
- The app watches that file and repaints the pets right away; a robot taken out of the pool is replaced.
- Without the file, the built-in characters (`DEFAULTS` in robots.js) are used.

## Run

    ./start.sh          # in the background, keeps running after the terminal closes
                        # (also run at login by ~/.config/autostart/session-pets.desktop)
    npm start           # in the foreground
    npm run demo        # fake sessions for a minute, to see every state and three subagents

## Testing

`PETS_DEV=1 ./node_modules/electron/dist/electron . --no-sandbox --remote-debugging-port=9333 --inspect=9334` exposes
`global.dev` (pets, isSeen, oldestAsk, notifyPhone, checkAway, stats, …) in the main process, and every pet page over
the debugging port, so features can be checked without moving the mouse or stealing focus.

## Notes

- Ubuntu leaves Electron's sandbox helper unusable, so the app starts with `--no-sandbox` until you run once:
  `sudo chown root:root node_modules/electron/dist/chrome-sandbox && sudo chmod 4755 node_modules/electron/dist/chrome-sandbox`.
  `start.sh` notices and drops the flag by itself (an `npm install` undoes the fix).
- Claude Code has no hook for "permission granted", so after you approve, the pet keeps waving until that tool finishes.
- A session killed without SessionEnd is noticed within 5 seconds (its `claude` process is gone) and its pet leaves.
- Hooks backups: `~/.claude/settings.json.bak-before-pets` (and `-v3`, before the compaction and failure hooks). To remove the pets, delete the hook entries that run `report.py`.
