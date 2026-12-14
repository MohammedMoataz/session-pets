// Session pets: exactly one floating robot per running interactive Claude Code session.
//
// Which sessions exist, their names and their status come from Claude Code's own session
// registry (~/.claude/sessions/<pid>.json), the same data the terminal tab header uses.
// The hooks (~/.claude/pets/report.py -> ~/.claude/pets/status/<session>.json) only add
// detail, such as which tool is running. See state.js for how the two are combined.
const { app, BrowserWindow, clipboard, dialog, globalShortcut, ipcMain, Menu, nativeImage, screen, shell, Tray } = require("electron");
const { execFile } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const Robots = require("./robots.js");
const { derive } = require("./state.js");
const { createStats } = require("./stats.js");

const HOME = os.homedir();
const REGISTRY_DIR = path.join(HOME, ".claude", "sessions");
const PETS_DIR = path.join(HOME, ".claude", "pets");
// Notifications: their own file (GNOME caches icons by path) and the same picture as a large image beside the text.
const NOTIFY_PNG = path.join(__dirname, "notify.png");
/** Every desktop pop-up goes through here: nothing is shown unless "notify" is turned on. */
function toast(args, opts, done) {
  if (settings.notify !== true) return;
  if (typeof opts === "function") [opts, done] = [{}, opts];
  execFile("notify-send", args, opts || {}, done || (() => {}));
}
const NOTIFY_ICON = ["-i", NOTIFY_PNG, "-h", `string:image-path:file://${NOTIFY_PNG}`];
const STATUS_DIR = path.join(PETS_DIR, "status");
const AGENTS_DIR = path.join(PETS_DIR, "agents"); // <session>/<agent>.json, one per subagent
const DEMO_DIR = path.join(PETS_DIR, "demo-sessions"); // fake registry entries written by demo.js
const ROSTER_FILE = path.join(PETS_DIR, "characters.json"); // managed on the artifact page
const PROJECTS_FILE = path.join(PETS_DIR, "projects.json"); // per-project robot and accessory, set from the pet menu
const ASK_DIR = path.join(PETS_DIR, "asks"); // permissions report.py is offering on the pet
const ANSWER_DIR = path.join(PETS_DIR, "answers"); // Allow / Deny clicked on the pet
const APPROVE_FILE = path.join(PETS_DIR, "approve.json"); // which permissions the pets offer: all | bash | off
const METERS_DIR = path.join(PETS_DIR, "meters"); // context use and usage limits, written by the status line
const IMAGES_DIR = path.join(PETS_DIR, "images"); // image characters' pictures, <asset id>.<ext>
const DOWNLOADS_DIR = path.join(HOME, "Downloads"); // "Download for the desktop" on the page saves packs here
const DAYS_DIR = path.join(PETS_DIR, "days"); // the end-of-day report's numbers, one file per date
const LIMIT_WARN = 80; // percent of the 5-hour or weekly limit: the tray icon turns amber
const LIMIT_TIRED = 95; // ... and every pet looks tired
const TUNE_NOTES = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66]; // a pentatonic scale for each session's own tune
const CROWD_AT = 5; // with more pets than this, the resting ones fold into one
const CORNERS = { br: "Bottom right", bl: "Bottom left", tr: "Top right", tl: "Top left" };
const CALL_APPS = /^(gnome-control-center|pavucontrol|easyeffects|session-pets|electron)$/i; // they listen to the mic, but are no call
const WIN_W = 200; // a main robot's window
const WIN_H = 268; // tall enough for a question and its options above the robot
const OLD_WIN_H = 214; // before questions: saved spots are moved once so no pet jumps
const KID_W = 120; // a subagent robot's window, smaller than the main one
const KID_H = 124;
const MAX_KIDS = 4; // subagent robots shown per session; more show as "+N"
const DONE_LINGER = 5; // seconds a finished subagent stays to smile before it leaves
const AGENT_QUIET = 15 * 60; // a subagent silent this long while its session is idle is gone
const SCAN_MS = 1000;

app.commandLine.appendSwitch("enable-transparent-visuals");
if (process.env.PETS_NO_GPU) app.disableHardwareAcceleration();
if (!app.requestSingleInstanceLock()) app.quit();

// ---------- settings (mute, remembered positions, robot per session, subagent spots) ----------
const settingsFile = () => path.join(app.getPath("userData"), "settings.json");
let settings = {
  muted: false, positions: {}, assign: {}, kidSpots: {}, quiet: "auto", group: true, home: { display: null, corner: "br" },
  sound: "chime", // chime | tune (each session its own) | voice (says the session's name)
  fadeSeen: true, // fade the pet of the terminal you are looking at
  bundle: false, // true folds every pet into one bundle you click to spread; off: each pet stands on its own
  notify: false, // desktop pop-ups (notify-send); off unless turned on in the tray menu
  arrange: true, // pets stand (and open from the bundle) in the order of their characters' positions
  phone: { url: "", after: 5, done: true }, // ntfy topic for "needs you" (and "is done") while you are away, and minutes away
};
function loadSettings() {
  try {
    settings = { ...settings, ...JSON.parse(fs.readFileSync(settingsFile(), "utf8")) };
  } catch {}
  settings.positions = settings.positions || {};
  settings.assign = settings.assign || {};
  settings.kidSpots = settings.kidSpots || {};
  settings.home = { display: null, corner: "br", ...(settings.home || {}) };
  if (!CORNERS[settings.home.corner]) settings.home.corner = "br";
  if (!["auto", "on", "off"].includes(settings.quiet)) settings.quiet = "auto";
  if (!["chime", "tune", "voice"].includes(settings.sound)) settings.sound = "chime";
  settings.phone = { url: "", after: 5, done: true, ...(settings.phone || {}) };
  // The pet window grew taller (its robot stays at the bottom): move saved spots up once.
  const grew = WIN_H - (settings.winH || OLD_WIN_H);
  if (grew) {
    for (const pos of Object.values(settings.positions)) if (pos && typeof pos.y === "number") pos.y -= grew;
    for (const spots of Object.values(settings.kidSpots)) for (const o of Object.values(spots || {})) if (o && typeof o.dy === "number") o.dy += grew;
    settings.winH = WIN_H;
    saveSettings();
  }
}
let saveTimer = null;
function saveSettings() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      fs.writeFileSync(settingsFile(), JSON.stringify(settings, null, 2));
    } catch {}
  }, 200);
}

// ---------- robots ----------
let roster = Robots.DEFAULTS.map(Robots.clean);
function loadRoster() {
  try {
    const list = JSON.parse(fs.readFileSync(ROSTER_FILE, "utf8"));
    const robots = (Array.isArray(list) ? list : list.robots || []).map(Robots.clean);
    roster = robots.length ? robots : Robots.DEFAULTS.map(Robots.clean);
  } catch {
    roster = Robots.DEFAULTS.map(Robots.clean);
  }
}
// Characters are handed out by position (the roster order); people (kind "person") go to the sessions you give them,
// and are handed out by position too once every robot is archived. Archived characters are never used.
const robotsOnly = () => roster.filter((r) => r.kind !== "person" && r.kind !== "image" && !r.archived);
// teammates: drawn people and image characters
const people = () => roster.filter((r) => (r.kind === "person" || r.kind === "image") && !r.archived);
/** What a pet window gets: an image character also gets the folder its pictures are in. */
const IMAGES_URL = require("url").pathToFileURL(IMAGES_DIR).href + "/";
const forWindow = (spec) => (spec && spec.kind === "image" ? { ...spec, base: IMAGES_URL } : spec);
const pool = () => {
  const all = robotsOnly();
  const on = all.filter((r) => r.enabled);
  return on.length ? on : all.length ? all : people().length ? people() : Robots.DEFAULTS.map(Robots.clean);
};
/** By position: the first character (in roster order) used by the fewest of `taken`, so the lowest free
 *  position when there is one; with every position in use it starts again from the top. No chance involved. */
function byPosition(live, taken) {
  const uses = new Map();
  for (const id of taken) uses.set(id, (uses.get(id) || 0) + 1);
  let best = live[0];
  for (const r of live) if ((uses.get(r.id) || 0) < (uses.get(best.id) || 0)) best = r;
  return best;
}
/** Each session keeps one character: a new session takes the first position no running session is using. */
function robotFor(key) {
  const live = pool();
  const owner = people().find((r) => r.id === settings.assign[key]);
  if (owner) return owner;
  const current = live.find((r) => r.id === settings.assign[key]);
  if (current) return current;
  const taken = Object.entries(settings.assign).filter(([k]) => k !== key && !k.includes("/")).map(([, v]) => v);
  const choice = byPosition(live, taken);
  settings.assign[key] = choice.id;
  saveSettings();
  return choice;
}

// ---------- per-project look ----------
let projects = {};
function loadProjects() {
  const p = readJson(PROJECTS_FILE);
  projects = p && typeof p === "object" && !Array.isArray(p) ? p : {};
}
function saveProjects() {
  try {
    fs.mkdirSync(PETS_DIR, { recursive: true });
    fs.writeFileSync(PROJECTS_FILE + ".tmp", JSON.stringify(projects, null, 2));
    fs.renameSync(PROJECTS_FILE + ".tmp", PROJECTS_FILE);
  } catch {}
}
// Each project's name tag gets its own colour, so many look-alike pets can be told apart.
const PROJECT_COLOURS = { Blue: "#3b82f6", Green: "#22c55e", Orange: "#f97316", Pink: "#ec4899", Purple: "#a855f7", Teal: "#14b8a6", Yellow: "#eab308", Red: "#ef4444" };
function projectColour(project) {
  const set = projects[project] && projects[project].colour;
  if (set && Object.values(PROJECT_COLOURS).includes(set)) return set;
  let h = 0;
  for (const ch of String(project || "")) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const all = Object.values(PROJECT_COLOURS);
  return all[h % all.length];
}

// ---------- the session's own colour (/color in Claude Code) ----------
// Claude Code records it in the session's transcript as {"type":"agent-color","agentColor":"red"}; "default" clears it.
// Only the bytes added since the last look are read, so big transcripts cost nothing after the first scan.
const TRANSCRIPTS_DIR = path.join(HOME, ".claude", "projects");
const SESSION_COLOURS = { red: "#ef4444", orange: "#f97316", yellow: "#eab308", green: "#22c55e", cyan: "#06b6d4", blue: "#3b82f6", purple: "#a855f7", pink: "#ec4899" };
const sessionColours = new Map(); // sessionId -> { file, off, rest, colour, looked }
function sessionColour(sessionId) {
  if (!sessionId) return null;
  let s = sessionColours.get(sessionId);
  if (!s) sessionColours.set(sessionId, (s = { file: null, off: 0, rest: Buffer.alloc(0), colour: null, looked: 0 }));
  if (!s.file) {
    if (Date.now() - s.looked < 30_000) return s.colour;
    s.looked = Date.now();
    try {
      for (const dir of fs.readdirSync(TRANSCRIPTS_DIR)) {
        const f = path.join(TRANSCRIPTS_DIR, dir, `${sessionId}.jsonl`);
        if (fs.existsSync(f)) { s.file = f; break; }
      }
    } catch {}
    if (!s.file) return s.colour;
  }
  let fd = null;
  try {
    const size = fs.statSync(s.file).size;
    if (size < s.off) Object.assign(s, { off: 0, rest: Buffer.alloc(0), colour: null }); // rewritten: read it again
    fd = fs.openSync(s.file, "r");
    while (s.off < size) {
      const chunk = Buffer.alloc(Math.min(4 << 20, size - s.off));
      const got = fs.readSync(fd, chunk, 0, chunk.length, s.off);
      if (!got) break;
      s.off += got;
      const buf = Buffer.concat([s.rest, chunk.subarray(0, got)]);
      const end = buf.lastIndexOf(10); // whole lines only; the rest waits for the next look
      s.rest = end < 0 ? buf : buf.subarray(end + 1);
      if (end < 0) continue;
      const text = buf.toString("utf8", 0, end);
      const at = text.lastIndexOf('"type":"agent-color"');
      if (at < 0) continue;
      const line = text.slice(text.lastIndexOf("\n", at) + 1, (text.indexOf("\n", at) + 1 || text.length + 1) - 1);
      try {
        const rec = JSON.parse(line);
        s.colour = SESSION_COLOURS[String(rec.agentColor || "").toLowerCase()] || null;
      } catch {}
    }
  } catch {
    s.file = null; // moved or gone: look for it again later
  } finally {
    if (fd !== null) try { fs.closeSync(fd); } catch {}
  }
  return s.colour;
}

/** The robot a session wears: its project's chosen robot if it has one, else its own one by position; plus the project's accessory. */
function lookFor(key, project) {
  const p = projects[project] || {};
  const fixed = p.robot && roster.find((r) => r.id === p.robot);
  const base = fixed || robotFor(key);
  return forWindow(p.acc && Robots.PARTS.acc[p.acc] && base.kind !== "image" ? { ...base, acc: p.acc } : base);
}

/** A subagent gets its own robot by position, different from its main robot and its siblings when the pool allows. */
function robotForAgent(key, agentId) {
  const akey = `${key}/${agentId}`;
  const live = pool();
  const current = live.find((r) => r.id === settings.assign[akey]);
  if (current) return current;
  // by position too: the first one its main robot and its siblings are not wearing
  const family = Object.entries(settings.assign).filter(([k]) => k === key || k.startsWith(key + "/")).map(([, v]) => v);
  const choice = byPosition(live, family);
  settings.assign[akey] = choice.id;
  saveSettings();
  return choice;
}

// ---------- reading Claude Code's state ----------
function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}
function list(dir) {
  try {
    return fs.readdirSync(dir).filter((f) => f.endsWith(".json") && !f.startsWith("."));
  } catch {
    return [];
  }
}
/** The kernel's start time of a process, to tell a live session from a reused pid. */
function procStart(pid) {
  try {
    const stat = fs.readFileSync(`/proc/${pid}/stat`, "utf8");
    return stat.slice(stat.lastIndexOf(")") + 2).split(" ")[19];
  } catch {
    return null;
  }
}

/** Live interactive sessions, one per claude process: Map key -> registry entry. */
function liveSessions() {
  const out = new Map();
  const entries = [
    ...list(REGISTRY_DIR).map((f) => readJson(path.join(REGISTRY_DIR, f))),
    ...list(DEMO_DIR).map((f) => ({ ...readJson(path.join(DEMO_DIR, f)), demo: true })),
  ];
  for (const reg of entries) {
    if (!reg || !reg.pid || !reg.sessionId) continue;
    if (reg.kind && reg.kind !== "interactive" && reg.kind !== "bg") continue; // background sessions get a pet too; daemons do not
    const start = procStart(reg.pid);
    if (!start) continue; // process gone
    if (reg.procStart && String(reg.procStart) !== start) continue; // pid reused by something else
    // One pet per claude process (a /clear keeps the pet); demo entries share the demo's pid.
    out.set(reg.demo ? `${reg.pid}-${start}-${reg.sessionId}` : `${reg.pid}-${start}`, reg);
  }
  return out;
}

/** A session's subagents, oldest first; drops finished and long-silent ones. */
function readAgents(sessionId, regStatus) {
  const dir = path.join(AGENTS_DIR, String(sessionId).replace(/\//g, "_"));
  const now = Date.now() / 1000;
  const out = [];
  for (const f of list(dir)) {
    const file = path.join(dir, f);
    const a = readJson(file);
    if (!a || !a.agent) continue;
    const finished = a.state === "done" && now - (a.ended || a.at || 0) > DONE_LINGER;
    const vanished = a.state !== "done" && regStatus === "idle" && now - (a.at || 0) > AGENT_QUIET;
    if (finished || vanished) {
      try { fs.unlinkSync(file); } catch {}
      continue;
    }
    out.push(a);
  }
  return out.sort((x, y) => (x.started || 0) - (y.started || 0));
}
/** Agent folders of sessions that are no longer running. */
function sweepAgentDirs(liveIds) {
  for (const d of (() => { try { return fs.readdirSync(AGENTS_DIR); } catch { return []; } })()) {
    if (liveIds.has(d)) continue;
    const dir = path.join(AGENTS_DIR, d);
    try {
      if (Date.now() - fs.statSync(dir).mtimeMs > 60_000) fs.rmSync(dir, { recursive: true, force: true });
    } catch {}
  }
}

/** Hook records by session id; removes records no live session can use any more. */
function hookRecords(liveIds) {
  const out = new Map();
  const now = Date.now() / 1000;
  for (const f of list(STATUS_DIR)) {
    const file = path.join(STATUS_DIR, f);
    const rec = readJson(file);
    if (!rec || !rec.session) continue;
    const orphan = !liveIds.has(rec.session) && (rec.pid ? !procStart(rec.pid) : now - (rec.at || 0) > 3600);
    if (orphan) {
      try { fs.unlinkSync(file); } catch {}
      continue;
    }
    out.set(rec.session, rec);
  }
  return out;
}

/** Permissions waiting for a click on a pet, by session, oldest first; drops ones whose hook has ended. */
function readAsks() {
  const out = new Map();
  for (const f of list(ASK_DIR)) {
    const file = path.join(ASK_DIR, f);
    const a = readJson(file);
    if (!a || !a.id || !a.session) continue;
    if (!a.hook_pid || !procStart(a.hook_pid)) {
      try { fs.unlinkSync(file); } catch {}
      continue;
    }
    if (!out.has(a.session)) out.set(a.session, []);
    out.get(a.session).push(a);
  }
  for (const v of out.values()) v.sort((x, y) => (x.at || 0) - (y.at || 0));
  return out;
}
function taskSummary(rec) {
  const all = rec && rec.tasks && typeof rec.tasks === "object" ? Object.values(rec.tasks).filter((t) => t && t.s) : [];
  if (!all.length) return null;
  const active = all.find((t) => t.s === "in_progress");
  return { done: all.filter((t) => t.s === "completed").length, total: all.length, active: active ? active.t : "" };
}
function approveMode() {
  const m = (readJson(APPROVE_FILE) || {}).mode;
  return ["all", "bash", "off"].includes(m) ? m : "all";
}

/** What the status line last saw: context use per session, and the account's usage limits. */
let meters = { ctx: new Map(), limits: null };
function readMeters() {
  const ctx = new Map();
  let newest = null;
  const now = Date.now() / 1000;
  for (const f of list(METERS_DIR)) {
    const m = readJson(path.join(METERS_DIR, f));
    if (!m || !m.session) continue;
    if (typeof m.ctx === "number") ctx.set(m.session, Math.round(m.ctx));
    if ((m.r5 != null || m.r7 != null) && (!newest || (m.at || 0) > (newest.at || 0))) newest = m;
  }
  let limits = null;
  if (newest) {
    const live = (pct, at) => (typeof pct === "number" && !(at && now > at) ? Math.round(pct) : 0); // past its reset it is 0 again
    limits = { r5: live(newest.r5, newest.r5at), r5at: newest.r5at || null, r7: live(newest.r7, newest.r7at), r7at: newest.r7at || null };
    limits.worst = Math.max(limits.r5, limits.r7);
  }
  meters = { ctx, limits };
}
/** Meter files of sessions long gone. */
function sweepMeters() {
  for (const f of list(METERS_DIR)) {
    const file = path.join(METERS_DIR, f);
    try {
      if (Date.now() - fs.statSync(file).mtimeMs > 2 * 86400_000) fs.unlinkSync(file);
    } catch {}
  }
}
const clock = (at) => (at ? new Date(at * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "");
function limitText(l) {
  if (!l) return "";
  return [l.r5 ? `5-hour limit ${l.r5}%${l.r5at ? ` (resets ${clock(l.r5at)})` : ""}` : "", l.r7 ? `week ${l.r7}%` : ""].filter(Boolean).join(" · ");
}
/** A short tune of three notes that belongs to one session's name. */
function tuneFor(name) {
  let h = 2166136261;
  for (const c of String(name)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return [0, 1, 2].map((i) => TUNE_NOTES[(h >>> (i * 5)) % TUNE_NOTES.length]);
}
/** The process and its parents, to match a session to the terminal window that holds it. */
function ancestry(pid) {
  const out = [];
  for (let p = Number(pid); p > 1 && out.length < 30; ) {
    out.push(p);
    try {
      const stat = fs.readFileSync(`/proc/${p}/stat`, "utf8");
      p = Number(stat.slice(stat.lastIndexOf(")") + 2).split(" ")[1]);
    } catch {
      break;
    }
  }
  return out;
}

// ---------- windows ----------
// A pet is the main robot's window plus one small window per subagent. Subagent windows
// sit where the person drags them, kept as an offset from the main robot, so they travel
// with it. One click-through overlay, made before any pet so it stays beneath them, draws
// the cables between the windows.

/** @typedef {{win: BrowserWindow, id: string, payload: object, json: string, ready: boolean, slot: number, offset: {dx: number, dy: number}, sock: object|null}} Kid */
/** @type {Map<string, {win: BrowserWindow, key: string, payload: object, json: string, ready: boolean, slot: number, hiddenWhile: string|null, posKey: string, kids: Map<string, Kid>, sock: object|null}>} */
const pets = new Map();

function floatWindow({ x, y, width, height, title, page, resizable = false }) {
  const win = new BrowserWindow({
    width,
    height,
    x,
    y,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: "#00000000",
    hasShadow: false,
    resizable,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    // On Linux this keeps the window out of the window manager's hands: no focus
    // stealing, no "is ready" notice, on top on every workspace.
    focusable: false,
    title,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
      autoplayPolicy: "no-user-gesture-required",
    },
  });
  win.setAlwaysOnTop(true, "floating");
  win.setVisibleOnAllWorkspaces(true);
  win.setMenu(null);
  win.loadFile(path.join(__dirname, page));
  return win;
}

function freeSlot() {
  const used = new Set([...pets.values()].map((p) => p.slot));
  let i = 0;
  while (used.has(i)) i++;
  return i;
}
/** The screen new pets start on: the one chosen in the menu, else the primary one. */
function homeDisplay() {
  return screen.getAllDisplays().find((d) => d.id === settings.home.display) || screen.getPrimaryDisplay();
}
function slotPosition(slot) {
  const wa = homeDisplay().workArea;
  const step = WIN_W - 40;
  const perRow = Math.max(1, Math.floor((wa.width - 40) / step));
  const col = slot % perRow;
  const row = Math.floor(slot / perRow);
  const right = settings.home.corner.endsWith("r");
  const bottom = settings.home.corner.startsWith("b");
  return {
    x: Math.round(right ? wa.x + wa.width - 10 - WIN_W - col * step : wa.x + 10 + col * step),
    y: Math.round(bottom ? wa.y + wa.height - WIN_H - row * WIN_H : wa.y + 6 + row * WIN_H),
  };
}
function onScreen(pos, w = WIN_W, h = WIN_H) {
  return screen.getAllDisplays().some(({ workArea: a }) =>
    pos.x + w / 2 >= a.x && pos.x + w / 2 <= a.x + a.width &&
    pos.y + h / 2 >= a.y && pos.y + h / 2 <= a.y + a.height);
}

/** A pet keeps its spot by session name when the person named it, else for this process only. */
const positionKey = (key, reg) => (reg.name && reg.nameSource === "user" ? `name:${reg.name}` : `pid:${key}`);

function compose(key, reg, rec, asks) {
  const view = derive(reg, rec, Date.now());
  const pending = (asks && asks.get(reg.sessionId)) || [];
  const ask = pending[0]
    ? { id: pending[0].id, tool: pending[0].tool, detail: pending[0].detail, full: pending[0].full, agent: pending[0].agent || null, more: pending.length - 1, at: pending[0].at || 0, question: pending[0].question || null }
    : null;
  if (ask) Object.assign(view, { state: "needs", tool: ask.tool, detail: ask.detail }); // offered on the pet: it is waiting for you
  const cwd = reg.cwd || (rec && rec.cwd) || "";
  const agents = readAgents(reg.sessionId, reg.status).map((a) => ({
    id: a.agent,
    label: a.label || a.type || "agent",
    type: a.type || "agent",
    state: a.state === "done" ? "done" : a.state === "working" ? "working" : a.state === "needs" ? "needs" : "thinking",
    tool: a.tool || null,
    detail: a.detail || "",
    robot: forWindow(robotForAgent(key, a.agent)),
  }));
  const ids = new Set(agents.map((a) => `${key}/${a.id}`));
  for (const k of Object.keys(settings.assign)) if (k.startsWith(key + "/") && !ids.has(k)) delete settings.assign[k];
  return {
    agents,
    more: Math.max(0, agents.length - MAX_KIDS),
    key,
    name: reg.name || path.basename(cwd) || "claude",
    project: path.basename(cwd),
    cwd,
    ...view,
    ask,
    tasks: taskSummary(rec),
    react: rec && rec.react && ["cheer", "wince"].includes(rec.react.kind) ? rec.react : null,
    robot: lookFor(key, path.basename(cwd)),
    files: rec && rec.files && typeof rec.files === "object" ? Object.entries(rec.files).reverse().slice(0, 60).map(([p, n]) => ({ path: p, n })) : [],
    summary: rec && typeof rec.summary === "string" ? rec.summary : null,
    question: (ask && ask.question) || (view.state === "needs" && rec && rec.question) || null,
    answerable: Boolean(ask && ask.question),
    loop: rec && rec.loop && rec.loop.why ? { why: rec.loop.why, at: rec.loop.at } : null,
    ctx: meters.ctx.has(reg.sessionId) ? meters.ctx.get(reg.sessionId) : null,
    sessionColour: reg.demo ? null : sessionColour(reg.sessionId), // set with /color in the session
    tune: tuneFor(reg.name || path.basename(cwd)),
    limitPct: meters.limits ? meters.limits.worst : 0, // (so a change in the limits repaints the pets)
  };
}

const muted = () => settings.muted || quiet.on;
const PET_SIZES = { small: 0.72, normal: 1, large: 1.2 }; // tray menu → Pet size
function send(pet) {
  if (!pet.ready || pet.win.isDestroyed()) return;
  const { agents, ...main } = pet.payload;
  pet.win.webContents.send("state", { ...main, robot: lookFor(pet.key, pet.payload.project), colour: projectColour(pet.payload.project), scale: PET_SIZES[settings.petSize] || 1, bg: Boolean(pet.reg && pet.reg.kind === "bg" && !pet.reg.demo), muted: muted(), quiet: quiet.on, sound: settings.sound, limits: meters.limits && meters.limits.worst >= LIMIT_WARN ? { ...meters.limits, text: limitText(meters.limits) } : null });
}
function sendKid(pet, kid) {
  if (!kid.ready || kid.win.isDestroyed()) return;
  kid.win.webContents.send("state", { ...kid.payload, parent: pet.payload.name, muted: muted(), quiet: quiet.on });
}
const sendAll = () => {
  for (const pet of pets.values()) {
    send(pet);
    for (const kid of pet.kids.values()) sendKid(pet, kid);
  }
  sendGroup();
};
/** Shown unless the person hid it until it changes, or it is folded into the resting group. */
const shouldShow = (pet) => pet.hiddenWhile === null && !pet.folded;
function showPet(pet) {
  if (pet.win.isDestroyed() || !pet.ready) return;
  if (!pet.win.isVisible()) pet.win.showInactive();
  for (const kid of pet.kids.values()) if (kid.ready && !kid.win.isDestroyed() && !kid.win.isVisible()) kid.win.showInactive();
}
function hidePet(pet) {
  if (pet.win.isDestroyed()) return;
  pet.win.hide();
  for (const kid of pet.kids.values()) if (!kid.win.isDestroyed()) kid.win.hide();
}

function createPet(key, reg, payload) {
  // (reg is kept on the pet for "jump to its terminal")
  const slot = freeSlot();
  let posKey = positionKey(key, reg);
  // Two live sessions with the same name must not share one spot.
  if ([...pets.values()].some((p) => p.posKey === posKey)) posKey = `pid:${key}`;
  const saved = settings.positions[posKey];
  const pos = saved && onScreen(saved) ? saved : slotPosition(slot);
  const win = floatWindow({ x: pos.x, y: pos.y, width: WIN_W, height: WIN_H, title: `Session pet: ${payload.name}`, page: "pet.html" });
  const pet = { win, key, reg, payload, json: JSON.stringify(payload), ready: false, slot, hiddenWhile: null, folded: false, posKey, kids: new Map(), sock: null };
  pets.set(key, pet);
  win.webContents.on("did-finish-load", () => {
    pet.ready = true;
    send(pet);
    if (shouldShow(pet)) win.showInactive();
    syncKids(pet);
    crowd();
  });
  win.on("closed", () => {
    if (pets.get(key) === pet) pets.delete(key);
  });
}

function removePet(key) {
  const pet = pets.get(key);
  if (!pet) return;
  pets.delete(key);
  for (const id of [...pet.kids.keys()]) removeKid(pet, id);
  for (const k of Object.keys(settings.assign)) if (k === key || k.startsWith(key + "/")) delete settings.assign[k];
  if (pet.posKey.startsWith("pid:")) {
    delete settings.positions[pet.posKey];
    delete settings.kidSpots[pet.posKey];
  }
  saveSettings();
  drawCables();
  setTimeout(() => { crowd(); updateTray(); }, 0);
  if (pet.win.isDestroyed()) return;
  pet.win.webContents.send("leave");
  setTimeout(() => !pet.win.isDestroyed() && pet.win.close(), 750);
}

// ---------- subagent windows ----------
/** Where a subagent in this slot first appears, relative to its main robot's window. */
function defaultSpot(pet, slot) {
  const [px, py] = pet.win.getPosition();
  const dy = WIN_H - KID_H - 2; // standing on the same line as the main robot
  const left = { dx: 34 - (slot + 1) * (KID_W - 10), dy };
  if (onScreen({ x: px + left.dx, y: py + dy }, KID_W, KID_H)) return left;
  const right = { dx: WIN_W - 34 + slot * (KID_W - 10), dy }; // main robot near the left edge
  if (onScreen({ x: px + right.dx, y: py + dy }, KID_W, KID_H)) return right;
  return { dx: (WIN_W - KID_W) / 2 + (slot % 2 ? 60 : -60), dy: -KID_H * (1 + Math.floor(slot / 2)) + 40 };
}
/** A slot keeps the spot the person last dragged a subagent in it to, for this session. */
function spotFor(pet, slot) {
  const saved = (settings.kidSpots[pet.posKey] || {})[slot];
  if (saved) {
    const [px, py] = pet.win.getPosition();
    if (onScreen({ x: px + saved.dx, y: py + saved.dy }, KID_W, KID_H)) return { ...saved };
  }
  return defaultSpot(pet, slot);
}

function syncKids(pet) {
  if (!pet.ready || pet.win.isDestroyed()) return;
  const shown = pet.payload.agents.slice(0, MAX_KIDS);
  const ids = new Set(shown.map((a) => a.id));
  for (const id of [...pet.kids.keys()]) if (!ids.has(id)) removeKid(pet, id);
  for (const a of shown) {
    const kid = pet.kids.get(a.id) || createKid(pet, a);
    const json = JSON.stringify(a);
    if (json === kid.json) continue;
    kid.payload = a;
    kid.json = json;
    sendKid(pet, kid);
  }
}

function createKid(pet, a) {
  const used = new Set([...pet.kids.values()].map((k) => k.slot));
  let slot = 0;
  while (used.has(slot)) slot++;
  const offset = spotFor(pet, slot);
  const [px, py] = pet.win.getPosition();
  const win = floatWindow({
    x: Math.round(px + offset.dx),
    y: Math.round(py + offset.dy),
    width: KID_W,
    height: KID_H,
    title: `Subagent: ${a.label}`,
    page: "kid.html",
  });
  const kid = { win, id: a.id, payload: a, json: "", ready: false, slot, offset, sock: null };
  pet.kids.set(a.id, kid);
  win.webContents.on("did-finish-load", () => {
    kid.ready = true;
    sendKid(pet, kid);
    if (shouldShow(pet)) win.showInactive();
  });
  return kid;
}

function removeKid(pet, id) {
  const kid = pet.kids.get(id);
  if (!kid) return;
  pet.kids.delete(id);
  drawCables();
  if (kid.win.isDestroyed()) return;
  kid.win.webContents.send("leave");
  setTimeout(() => !kid.win.isDestroyed() && kid.win.close(), 600);
}

function placeKids(pet) {
  const [px, py] = pet.win.getPosition();
  for (const kid of pet.kids.values()) {
    if (!kid.win.isDestroyed()) kid.win.setPosition(Math.round(px + kid.offset.dx), Math.round(py + kid.offset.dy));
  }
}

// ---------- cables ----------
let wires = null; // { win, ready, bounds }
function createWires() {
  const win = floatWindow({ x: -40, y: -40, width: 8, height: 8, title: "Session pet cables", page: "wires.html", resizable: true });
  win.setIgnoreMouseEvents(true);
  wires = { win, ready: false, bounds: { x: -40, y: -40, width: 8, height: 8 }, last: "" };
  win.webContents.on("did-finish-load", () => {
    wires.ready = true;
    wires.last = "";
    drawCables();
  });
  win.showInactive(); // mapped first, so every robot window stacks above it
}

/** A cable from the main robot's side to the subagent's, sagging like a real one. */
function cable(pet, kid) {
  const [px, py] = pet.win.getPosition();
  const [kx, ky] = kid.win.getPosition();
  const m = { x: px + pet.sock.x, y: py + pet.sock.y, w: pet.sock.width, h: pet.sock.height };
  const k = { x: kx + kid.sock.x, y: ky + kid.sock.y, w: kid.sock.width, h: kid.sock.height };
  const leftOf = k.x + k.w / 2 < m.x + m.w / 2;
  const dir = leftOf ? -1 : 1;
  const from = { x: m.x + m.w * (leftOf ? 0.24 : 0.76), y: m.y + m.h * 0.62 };
  const to = { x: k.x + k.w * (leftOf ? 0.8 : 0.2), y: k.y + k.h * 0.6 };
  const sag = Math.min(140, Math.max(22, Math.hypot(to.x - from.x, to.y - from.y) * 0.28));
  const c1 = { x: from.x + dir * 28, y: from.y + sag };
  const c2 = { x: to.x - dir * 28, y: to.y + sag };
  return { from, c1, c2, to, state: kid.payload.state };
}

function drawCables() {
  if (!wires || wires.win.isDestroyed()) return;
  const list = [];
  for (const pet of pets.values()) {
    if (!pet.sock || !shouldShow(pet) || pet.win.isDestroyed()) continue;
    for (const kid of pet.kids.values()) if (kid.sock && !kid.win.isDestroyed()) list.push(cable(pet, kid));
  }
  if (!list.length) {
    if (wires.bounds.width > 8) {
      wires.bounds = { x: -40, y: -40, width: 8, height: 8 };
      wires.win.setBounds(wires.bounds);
    }
    if (wires.ready && wires.last !== "[]") wires.win.webContents.send("cables", []);
    wires.last = "[]";
    return;
  }
  const pts = list.flatMap((c) => [c.from, c.c1, c.c2, c.to]);
  const need = {
    x: Math.floor(Math.min(...pts.map((p) => p.x))) - 12,
    y: Math.floor(Math.min(...pts.map((p) => p.y))) - 12,
  };
  need.width = Math.ceil(Math.max(...pts.map((p) => p.x))) + 12 - need.x;
  need.height = Math.ceil(Math.max(...pts.map((p) => p.y))) + 12 - need.y;
  const b = wires.bounds;
  const fits = need.x >= b.x && need.y >= b.y && need.x + need.width <= b.x + b.width && need.y + need.height <= b.y + b.height;
  const roomy = b.width - need.width > 400 || b.height - need.height > 400;
  if (!fits || roomy) {
    // a little spare room, so dragging does not resize the overlay on every move
    wires.bounds = { x: need.x - 60, y: need.y - 60, width: need.width + 120, height: need.height + 120 };
    wires.win.setBounds(wires.bounds);
  }
  const o = wires.bounds;
  const r = (n) => Math.round(n * 10) / 10;
  const out = list.map((c) => ({
    d: `M${r(c.from.x - o.x)} ${r(c.from.y - o.y)}C${r(c.c1.x - o.x)} ${r(c.c1.y - o.y)} ${r(c.c2.x - o.x)} ${r(c.c2.y - o.y)} ${r(c.to.x - o.x)} ${r(c.to.y - o.y)}`,
    from: { x: r(c.from.x - o.x), y: r(c.from.y - o.y) },
    to: { x: r(c.to.x - o.x), y: r(c.to.y - o.y) },
    state: c.state,
  }));
  const json = JSON.stringify(out);
  if (json === wires.last || !wires.ready) return;
  wires.last = json;
  wires.win.webContents.send("cables", out);
}

function scan() {
  const sessions = liveSessions();
  const records = hookRecords(new Set([...sessions.values()].map((r) => r.sessionId)));
  const asks = readAsks();
  readMeters();
  const counted = [];
  for (const [key, reg] of sessions) {
    const payload = compose(key, reg, records.get(reg.sessionId), asks);
    counted.push({ ...payload, sessionId: reg.sessionId, demo: Boolean(reg.demo) });
    const pet = pets.get(key);
    if (!pet) {
      createPet(key, reg, payload);
      continue;
    }
    pet.reg = reg;
    // You are looking at its terminal: fade it, and count a Done as seen.
    payload.seen = isSeen(pet);
    if (payload.seen && payload.state === "done") pet.ackSince = payload.since;
    payload.ack = payload.state === "done" && pet.ackSince === payload.since;
    if (pet.posKey.startsWith("pid:") && reg.nameSource === "user" && reg.name) {
      const named = positionKey(key, reg);
      if (![...pets.values()].some((p) => p !== pet && p.posKey === named)) pet.posKey = named;
    }
    const json = JSON.stringify({ ...payload, since: Math.round(payload.since), quiet: Math.floor(payload.quiet / 60) });
    if (json === pet.json) continue;
    if (payload.state === "needs" && (!pet.payload || pet.payload.state !== "needs" || pet.payload.since !== payload.since)) notifyNeeds(pet, payload);
    pet.payload = payload;
    pet.json = json;
    if (pet.win.isDestroyed()) continue;
    pet.win.setTitle(`Session pet: ${payload.name}`);
    if (pet.hiddenWhile !== null && pet.hiddenWhile !== `${payload.state}|${payload.tool}`) {
      pet.hiddenWhile = null;
      if (shouldShow(pet)) showPet(pet);
    }
    send(pet);
    syncKids(pet);
  }
  crowd();
  for (const key of [...pets.keys()]) if (!sessions.has(key)) removePet(key);
  for (const k of Object.keys(settings.assign)) {
    const key = k.split("/")[0];
    if (!sessions.has(key) && !pets.has(key)) delete settings.assign[k];
  }
  sweepAgentDirs(new Set([...sessions.values()].map((r) => r.sessionId)));
  const liveIds = new Set([...sessions.values()].map((r) => r.sessionId));
  for (const id of sessionColours.keys()) if (!liveIds.has(id)) sessionColours.delete(id);
  drawCables();
  stats.tick(counted);
  refreshAskWindow();
}

// ---------- the window in front (active.py): fade the pet you are already looking at ----------
let front = { wid: 0, pid: 0, title: "" };
function watchFront() {
  const child = require("child_process").spawn("python3", [path.join(__dirname, "active.py")], { stdio: ["ignore", "pipe", "ignore"] });
  let buf = "";
  child.stdout.on("data", (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i);
      buf = buf.slice(i + 1);
      try {
        front = JSON.parse(line);
        scanSoon();
      } catch {}
    }
  });
  child.on("exit", () => {
    front = { wid: 0, pid: 0, title: "" };
    if (!app.isQuitting) setTimeout(watchFront, 5000);
  });
  app.on("will-quit", () => child.kill());
}
function isSeen(pet) {
  if (!settings.fadeSeen || !front.pid || !pet.reg || pet.reg.demo) return false;
  pet.chain = pet.chain && pet.chain[0] === pet.reg.pid ? pet.chain : ancestry(pet.reg.pid);
  if (!pet.chain.includes(front.pid)) return false;
  // Claude Code shows a named session's name as the terminal title, so the tab in front tells.
  if (pet.reg.name) return front.title.includes(pet.reg.name);
  // Unnamed: only when no other session lives in that window
  return [...pets.values()].filter((p) => p.reg && !p.reg.demo && (p.chain || (p.chain = ancestry(p.reg.pid))).includes(front.pid)).length === 1;
}

let scanTimer = null;
const scanSoon = () => {
  clearTimeout(scanTimer);
  scanTimer = setTimeout(scan, 50);
};
function watch(dir, fn, opts = {}) {
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.watch(dir, opts, fn);
  } catch (err) {
    console.error(`watch ${dir} failed (polling covers it):`, err.message);
  }
}

// ---------- image characters from the page ----------
// "Download for the desktop" on the page saves session-pets-<id>.json in Downloads: the character and its
// pictures. Here the pictures go to ~/.claude/pets/images and the character into characters.json; the pack
// file is then moved into images/packs so Downloads stays tidy.
const PACK_RE = /^session-pets-[\w.-]+( \(\d+\))?\.json$/;
const DATA_RE = /^data:image\/(png|jpeg|webp|gif);base64,([A-Za-z0-9+/]+=*)$/;
function importPacks() {
  let names = [];
  try {
    names = fs.readdirSync(DOWNLOADS_DIR).filter((n) => PACK_RE.test(n));
  } catch {
    return;
  }
  for (const name of names) {
    const file = path.join(DOWNLOADS_DIR, name);
    try {
      const pack = JSON.parse(fs.readFileSync(file, "utf8"));
      if (!pack || pack.type !== "session-pets-character" || !pack.spec || pack.spec.kind !== "image") continue;
      const spec = Robots.clean(pack.spec);
      fs.mkdirSync(path.join(IMAGES_DIR, "packs"), { recursive: true });
      for (const v of Object.values(spec.imgs)) {
        const m = DATA_RE.exec(String((pack.images || {})[v.id] || ""));
        if (!m) continue;
        const buf = Buffer.from(m[2], "base64");
        if (buf.length > 20 * 1024 * 1024) continue;
        fs.writeFileSync(path.join(IMAGES_DIR, `${v.id}.${v.ext}`), buf);
      }
      let list = [];
      try {
        list = JSON.parse(fs.readFileSync(ROSTER_FILE, "utf8"));
      } catch {}
      if (!Array.isArray(list)) list = [];
      const { base, ...keep } = spec;
      const at = list.findIndex((r) => r && r.id === spec.id);
      if (at >= 0) list[at] = keep;
      else list.push(keep);
      fs.writeFileSync(ROSTER_FILE + ".tmp", JSON.stringify(list, null, 2));
      fs.renameSync(ROSTER_FILE + ".tmp", ROSTER_FILE);
      fs.renameSync(file, path.join(IMAGES_DIR, "packs", `${Date.now()}-${name}`));
      toast(["-a", "Session pets", ...NOTIFY_ICON, "Session pets", `${spec.name} is ready: ${Object.keys(spec.imgs).length} pictures added.`], () => {});
    } catch (err) {
      console.error(`importing ${name}:`, err.message);
    }
  }
}

// ---------- many sessions: resting ones fold into one group robot ----------
let group = null; // { win, ready, members: [] }
let expandUntil = 0; // clicking the group shows every pet for a minute

function crowd() {
  const all = [...pets.values()].filter((p) => p.ready);
  const resting = all.filter((p) => ["idle", "done"].includes(p.payload.state) && p.hiddenWhile === null && !p.payload.ask && !p.kids.size);
  // Bundle mode (the default): every visible pet folds into one bundle; clicking it opens them (openBundle).
  const bundling = settings.bundle !== false;
  const visible = all.filter((p) => p.hiddenWhile === null);
  const closed = Date.now() > expandUntil;
  const fold = bundling
    ? (closed && visible.length >= 2 ? visible : [])
    : settings.group && all.length > CROWD_AT && closed && resting.length >= 2 ? resting : [];
  const ids = new Set(fold.map((p) => p.key));
  for (const p of all) {
    const was = p.folded;
    p.folded = ids.has(p.key);
    if (was === p.folded) continue;
    if (p.folded) hidePet(p);
    else if (shouldShow(p)) showPet(p);
  }
  let inBundle = bundling ? (visible.length >= 2 ? visible : []) : fold; // open or not, the bundle stays as the anchor
  if (settings.arrange) inBundle = [...inBundle].sort((a, b) => rankOf(a) - rankOf(b)); // listed by position
  const members = inBundle.map((p) => ({ key: p.key, name: p.payload.name, state: p.payload.state, since: p.payload.since, robot: lookFor(p.key, p.payload.project) }));
  if (!members.length) {
    if (group && !group.win.isDestroyed()) group.win.hide();
    if (group) group.members = [];
    arrange();
    drawCables();
    return;
  }
  if (!group || group.win.isDestroyed()) {
    // Its own remembered spot, else the spot of the first pet it folds in (now free).
    const saved = settings.positions.group;
    const [fx, fy] = (fold[0] || inBundle[0]).win.getPosition();
    const pos = saved && onScreen(saved) ? saved : { x: fx, y: fy };
    const win = floatWindow({ x: pos.x, y: pos.y, width: WIN_W, height: WIN_H, title: "Resting sessions", page: "group.html" });
    group = { win, ready: false, members };
    win.webContents.on("did-finish-load", () => {
      group.ready = true;
      sendGroup();
      if (group.members.length) win.showInactive();
    });
  }
  group.members = members;
  sendGroup();
  if (group.ready && !group.win.isVisible()) group.win.showInactive();
  arrange();
  drawCables();
}
// ---------- the bundle: click it and every pet spreads out beside it; they fold back by themselves ----------
const BUNDLE_OPEN_MS = 20_000; // after the mouse was last on a pet
let collapseTimer = null;
const bundleOpen = () => settings.bundle !== false && Date.now() <= expandUntil;
function scheduleCollapse() {
  clearTimeout(collapseTimer);
  collapseTimer = setTimeout(() => {
    if (Date.now() >= expandUntil) {
      crowd();
      drawCables();
    } else scheduleCollapse();
  }, Math.max(200, expandUntil - Date.now() + 100));
}
/** Lay the pets out in rows beside the bundle, toward the middle of the screen (not saved as their spots). */
function layoutBundle() {
  if (!group || group.win.isDestroyed()) return;
  const [gx, gy] = group.win.getPosition();
  const wa = screen.getDisplayNearestPoint({ x: gx + WIN_W / 2, y: gy + WIN_H / 2 }).workArea;
  const left = gx + WIN_W / 2 > wa.x + wa.width / 2;
  const up = gy + WIN_H / 2 > wa.y + wa.height / 2;
  const rank = (st) => (st === "needs" ? 0 : ["working", "thinking", "compacting", "stale"].includes(st) ? 1 : 2);
  const list = [...pets.values()].filter((p) => p.ready && p.hiddenWhile === null)
    .sort((a, b) => settings.arrange
      ? rankOf(a) - rankOf(b) // by their characters' positions, 1 nearest the bundle
      : rank(a.payload.state) - rank(b.payload.state) || String(a.payload.name).localeCompare(String(b.payload.name)));
  // Far enough apart that bubbles and name tags (up to ~190 px wide) do not cover each other; closer only
  // when that many pets would not fit on the screen otherwise.
  const room = left ? gx - wa.x : wa.x + wa.width - WIN_W - gx; // for columns beside the bundle
  const vroom = up ? gy - wa.y : wa.y + wa.height - WIN_H - gy; // for rows above or below it
  const fit = (sx, sy) => ({ cols: Math.max(1, Math.floor(room / sx)), rows: Math.max(1, Math.floor(vroom / sy) + 1) });
  let stepX = WIN_W + 12;
  let stepY = 236;
  let f = fit(stepX, stepY);
  while (f.cols * f.rows < list.length && (stepX > 170 || stepY > 190)) {
    stepX = Math.max(170, stepX - 10);
    stepY = Math.max(190, stepY - 10);
    f = fit(stepX, stepY);
  }
  const perRow = Math.min(f.cols, Math.max(6, Math.ceil(list.length / f.rows)));
  list.forEach((pet, i) => {
    const col = i % perRow;
    const row = Math.floor(i / perRow);
    let x = left ? gx - (col + 1) * stepX : gx + (col + 1) * stepX;
    let y = up ? gy - row * stepY : gy + row * stepY;
    x = Math.min(Math.max(x, wa.x), wa.x + wa.width - WIN_W);
    y = Math.min(Math.max(y, wa.y), wa.y + wa.height - WIN_H);
    if (!pet.win.isDestroyed()) pet.win.setPosition(Math.round(x), Math.round(y));
    placeKids(pet);
  });
}
function openBundle() {
  if (!group || group.win.isDestroyed() || !group.members.length) return;
  expandUntil = Date.now() + BUNDLE_OPEN_MS;
  layoutBundle();
  crowd();
  for (const pet of pets.values()) if (!pet.folded && !pet.win.isDestroyed() && pet.win.isVisible()) pet.win.moveTop();
  drawCables();
  scheduleCollapse();
}
function closeBundle() {
  expandUntil = 0;
  clearTimeout(collapseTimer);
  crowd();
  drawCables();
}
/** The mouse is on a pet: keep the bundle open a while longer. */
function keepBundleOpen() {
  if (!bundleOpen()) return;
  expandUntil = Math.max(expandUntil, Date.now() + BUNDLE_OPEN_MS);
  scheduleCollapse();
}
/** Bundle mode off: every pet goes back to its own spot. */
function restoreHomes() {
  for (const pet of pets.values()) {
    const saved = settings.positions[pet.posKey];
    const home = saved && onScreen(saved) ? saved : slotPosition(pet.slot);
    if (!pet.win.isDestroyed()) pet.win.setPosition(home.x, home.y);
    placeKids(pet);
  }
}
function toggleBundle() {
  settings.bundle = settings.bundle === false;
  changed();
  expandUntil = 0;
  if (settings.bundle === false) restoreHomes();
  crowd();
  drawCables();
}
ipcMain.on("hover", () => keepBundleOpen());


// ---------- pets stand in a row by their characters' positions (the roster order) ----------
// They read 1, 2, 3 left to right from the home corner's side; the resting group comes after the last.
// The row is rebuilt whenever who is shown, a character or a position changes. A pet you drag stays
// where you put it until then. Off in the tray menu, pets keep the spots you drag them to instead.
const rankOf = (pet) => {
  const id = pet.payload && pet.payload.robot && pet.payload.robot.id;
  const i = roster.findIndex((r) => r.id === id);
  return i < 0 ? roster.length : i;
};
let rowSig = "";
function arrange(force = false) {
  if (!settings.arrange || settings.bundle !== false) return; // bundle mode lays pets out itself (by position too)
  const row = [...pets.values()]
    .filter((p) => p.ready && !p.folded && p.hiddenWhile === null && !p.win.isDestroyed())
    .sort((a, b) => rankOf(a) - rankOf(b)); // stable: two sessions on one character keep their start order
  const withGroup = Boolean(group && !group.win.isDestroyed() && group.members.length);
  const d = homeDisplay();
  const sig = [d.id, settings.home.corner, JSON.stringify(d.workArea), withGroup, ...row.map((p) => `${p.key}:${rankOf(p)}`)].join("|");
  const fresh = force || sig !== rowSig;
  rowSig = sig;
  // a pet you dragged stays put until the row changes; the rest are put back (a window shown just after
  // it was moved can land on its old spot, so this runs on every scan, not only when the row changes)
  if (fresh) for (const p of row) p.dragged = false;
  // slots grow away from the home corner; from a right-hand corner fill them backwards so the row reads 1, 2, 3 left to right
  const fromRight = settings.home.corner.endsWith("r");
  const n = row.length + (withGroup ? 1 : 0);
  let moved = false;
  row.forEach((pet, i) => {
    pet.slot = fromRight ? n - 1 - i : i;
    if (pet.dragged || drags.has(pet.win)) return;
    const home = slotPosition(pet.slot);
    const [x, y] = pet.win.getPosition();
    if (x === home.x && y === home.y) return;
    pet.win.setPosition(home.x, home.y);
    placeKids(pet);
    moved = true;
  });
  if (withGroup && !(group.dragged && !fresh) && !drags.has(group.win)) {
    if (fresh) group.dragged = false;
    const home = slotPosition(fromRight ? 0 : row.length);
    const [x, y] = group.win.getPosition();
    if (x !== home.x || y !== home.y) { group.win.setPosition(home.x, home.y); moved = true; }
  }
  if (moved) drawCables();
}
function sendGroup() {
  if (!group || !group.ready || group.win.isDestroyed()) return;
  group.win.webContents.send("state", { members: group.members, quiet: quiet.on, bundle: settings.bundle !== false, open: bundleOpen() });
}

// ---------- quiet mode: no chime and small pets during calls and full-screen work ----------
const quiet = { on: false, why: "" };
function setQuiet(on, why) {
  if (on === quiet.on && why === quiet.why) return;
  Object.assign(quiet, { on, why });
  sendAll();
  updateTray();
}
function run(cmd, args) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: 4000, maxBuffer: 32 * 1024 * 1024 }, (err, out) => resolve(err ? "" : out));
  });
}
async function checkQuiet() {
  if (settings.quiet !== "auto") return setQuiet(settings.quiet === "on", settings.quiet === "on" ? "switched on" : "");
  let full = false;
  const active = /#\s*(0x[0-9a-f]+)/i.exec(await run("xprop", ["-root", "_NET_ACTIVE_WINDOW"]));
  if (active && active[1] !== "0x0") full = (await run("xprop", ["-id", active[1], "_NET_WM_STATE"])).includes("_NET_WM_STATE_FULLSCREEN");
  let call = "";
  try {
    for (const node of JSON.parse((await run("pw-dump", [])) || "[]")) {
      const info = node.info || {};
      const props = info.props || {};
      if (!["Stream/Input/Audio", "Stream/Input/Video"].includes(props["media.class"]) || info.state !== "running") continue;
      const who = props["application.process.binary"] || props["application.name"] || "";
      if (!CALL_APPS.test(who)) { call = props["application.name"] || who; break; }
    }
  } catch {}
  setQuiet(full || Boolean(call), full ? "a full-screen window" : call ? `${call} is using the microphone` : "");
}

// ---------- app menu: the tray icon, and the bottom of every pet's menu ----------
let tray = null;
function showAll() {
  if (settings.bundle !== false && group && group.members.length) return openBundle();
  expandUntil = Date.now() + 60_000;
  for (const pet of pets.values()) {
    pet.hiddenWhile = null;
    pet.folded = false;
    showPet(pet);
    if (!pet.win.isDestroyed()) pet.win.moveTop();
    for (const kid of pet.kids.values()) if (!kid.win.isDestroyed()) kid.win.moveTop();
  }
  crowd();
  drawCables();
  setTimeout(crowd, 60_500);
}
function hideAll() {
  for (const pet of pets.values()) {
    pet.hiddenWhile = `${pet.payload.state}|${pet.payload.tool}`;
    hidePet(pet);
  }
  if (group && !group.win.isDestroyed()) group.win.hide();
  drawCables();
}
function lineUp() {
  let i = 0;
  for (const pet of pets.values()) {
    delete settings.positions[pet.posKey];
    pet.slot = i++;
    const home = slotPosition(pet.slot);
    if (!pet.win.isDestroyed()) pet.win.setPosition(home.x, home.y);
    placeKids(pet);
  }
  delete settings.positions.group;
  if (group && !group.win.isDestroyed()) {
    const home = slotPosition(i);
    group.win.setPosition(home.x, home.y);
  }
  saveSettings();
  arrange(true);
  drawCables();
}
const changed = () => {
  saveSettings();
  sendAll();
  updateTray();
};
function appMenu() {
  const displays = screen.getAllDisplays();
  const primary = screen.getPrimaryDisplay().id;
  const mode = approveMode();
  const setApprove = (m) => {
    try {
      fs.writeFileSync(APPROVE_FILE, JSON.stringify({ mode: m }));
    } catch {}
    updateTray();
  };
  return [
    {
      label: quiet.on ? `Quiet mode: on (${quiet.why})` : "Quiet mode",
      submenu: [
        { label: "Automatic: during calls and full-screen windows", type: "radio", checked: settings.quiet === "auto", click: () => { settings.quiet = "auto"; changed(); checkQuiet(); } },
        { label: "On  (Super+Alt+Q)", type: "radio", checked: settings.quiet === "on", click: () => { settings.quiet = "on"; changed(); checkQuiet(); } },
        { label: "Off", type: "radio", checked: settings.quiet === "off", click: () => { settings.quiet = "off"; changed(); checkQuiet(); } },
      ],
    },
    { label: "Mute sounds", type: "checkbox", checked: settings.muted, click: () => { settings.muted = !settings.muted; changed(); } },
    {
      label: "Pet size",
      submenu: [["small", "Small"], ["normal", "Normal"], ["large", "Large"]].map(([id, name]) => ({
        label: name,
        type: "radio",
        checked: (settings.petSize || "normal") === id,
        click: () => { settings.petSize = id; changed(); sendAll(); },
      })),
    },
    { label: "New Claude session…  (Super+Alt+C)", click: openLaunch },
    { label: "Open the session waiting longest  (Super+Alt+N)", click: openNextWaiting },
    { label: "Show desktop notifications", type: "checkbox", checked: settings.notify === true, click: () => { settings.notify = settings.notify !== true; changed(); } },
    {
      label: "When a session needs you",
      submenu: [
        { label: "Play the same chime", type: "radio", checked: settings.sound === "chime", click: () => { settings.sound = "chime"; changed(); } },
        { label: "Play each session's own tune", type: "radio", checked: settings.sound === "tune", click: () => { settings.sound = "tune"; changed(); } },
        { label: "Say the session's name", type: "radio", checked: settings.sound === "voice", click: () => { settings.sound = "voice"; changed(); } },
      ],
    },
    { label: `Phone alerts when I'm away${settings.phone.url ? " (on)" : ""}…`, click: openPhone },
    { label: "Your day…", click: openReport },
    { label: "Answer the oldest waiting permission  (Super+Alt+A)", click: openAskWindow },
    { type: "separator" },
    { label: "Show all pets  (Super+Alt+P)", click: showAll },
    { label: "Hide all pets until they change", click: hideAll },
    { label: "Line up all pets in their corner", click: lineUp },
    { label: "Stand pets in order of their position", type: "checkbox", checked: settings.arrange, click: () => { settings.arrange = !settings.arrange; changed(); arrange(true); } },
    { label: "Fade the pet of the terminal in front", type: "checkbox", checked: settings.fadeSeen, click: () => { settings.fadeSeen = !settings.fadeSeen; changed(); scanSoon(); } },
    { label: "Keep all pets in one bundle (click it to open them)", type: "checkbox", checked: settings.bundle !== false, click: toggleBundle },
    { label: `Group resting sessions when more than ${CROWD_AT}`, type: "checkbox", checked: settings.group, click: () => { settings.group = !settings.group; changed(); crowd(); } },
    {
      label: "New pets start on",
      submenu: displays.map((d, i) => ({
        label: `${d.id === primary ? "Main screen" : `Screen ${i + 1}`} (${d.size.width}×${d.size.height})`,
        submenu: Object.entries(CORNERS).map(([c, name]) => ({
          label: name,
          type: "radio",
          checked: homeDisplay().id === d.id && settings.home.corner === c,
          click: () => {
            settings.home = { display: d.id, corner: c };
            changed();
          },
        })),
      })),
    },
    {
      label: "Answer permissions from the pets",
      submenu: [
        { label: "Every tool", type: "radio", checked: mode === "all", click: () => setApprove("all") },
        { label: "Only Bash commands", type: "radio", checked: mode === "bash", click: () => setApprove("bash") },
        { label: "Off: only in the terminal", type: "radio", checked: mode === "off", click: () => setApprove("off") },
      ],
    },
    { type: "separator" },
    { label: "Quit session pets", click: () => app.quit() },
  ];
}
function trayIcon(warn = false) {
  // tray.png is cut and sharpened for the top bar's 22 px (tray@2x.png on HiDPI); shrinking icon.png here blurred it
  let small = nativeImage.createFromPath(path.join(__dirname, "tray.png"));
  if (small.isEmpty()) small = nativeImage.createFromPath(path.join(__dirname, "icon.png")).resize({ width: 22, height: 22 });
  if (small.isEmpty()) return small;
  if (!warn) return small;
  // near a usage limit: an amber dot in the corner
  const { width, height } = small.getSize();
  const px = small.toBitmap(); // BGRA
  const cx = width - 6, cy = height - 6;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d > 5.5) continue;
      const i = (y * width + x) * 4;
      const [b, g, r] = d > 4.3 ? [20, 10, 30] : [0, 166, 246];
      px[i] = b; px[i + 1] = g; px[i + 2] = r; px[i + 3] = 255;
    }
  }
  return nativeImage.createFromBitmap(px, { width, height });
}
let trayWarn = null;
function createTray() {
  try {
    tray = new Tray(trayIcon());
    tray.setToolTip("Session pets");
    updateTray();
  } catch (err) {
    console.error("tray:", err.message);
  }
}
function updateTray() {
  if (!tray) return;
  const count = pets.size;
  const lim = meters.limits;
  const loginLv = loginWatch.level();
  const warn = Boolean((lim && lim.worst >= LIMIT_WARN) || loginLv);
  if (warn !== trayWarn) {
    trayWarn = warn;
    tray.setImage(trayIcon(warn));
  }
  tray.setToolTip(`Session pets: ${count} session${count === 1 ? "" : "s"}${quiet.on ? " · quiet" : ""}${lim ? "\n" + limitText(lim) : ""}${loginLv ? "\n" + loginLv.text : ""}`);
  tray.setContextMenu(Menu.buildFromTemplate([
    ...(loginLv ? [{ label: `⚠ ${loginLv.text} · Renew login…`, click: openLogin }, { type: "separator" }] : []),
    { label: `${count} session${count === 1 ? "" : "s"} running`, enabled: false },
    ...(lim ? [{ label: `${warn ? "⚠ " : ""}${limitText(lim) || "Usage limits: low"}`, enabled: false }] : []),
    ...[...pets.values()].map((p) => ({ label: `${p.payload.name}: ${p.payload.state}`, click: () => focusTerminal(p) })),
    { type: "separator" },
    ...appMenu(),
  ]));
}

// ---------- a desktop notification when a session starts waiting for you ----------
// Clicking "Open" on it opens the session. Not in quiet mode, and it can be turned off in the tray menu.
function notifyNeeds(pet, payload) {
  if (quiet.on || !pet.reg || pet.reg.demo) return;
  const what = payload.question ? "has a question" : payload.ask && payload.ask.tool ? `asks to use ${payload.ask.tool}` : payload.tool ? `asks to use ${payload.tool}` : "needs you";
  const body = payload.ask && payload.ask.full ? String(payload.ask.full).slice(0, 200) : "";
  toast(["-a", "Session pets", "-u", "critical", ...NOTIFY_ICON, "-A", "open=Open", "--wait", `${payload.name} ${what}`, body],
    { timeout: 30 * 60_000 }, (err, out) => {
      if (!err && String(out).trim() === "open") focusTerminal(pets.get(pet.key));
    });
}

// ---------- jump to a session's terminal ----------
function focusTerminal(pet) {
  if (!pet || !pet.reg || pet.reg.demo) return;
  if (pet.reg.kind === "bg") return openBackground(pet); // a background session opens with `claude attach`
  execFile("python3", [path.join(__dirname, "focus.py"), String(pet.reg.pid), pet.reg.name || ""], { timeout: 8000 }, () => {});
}

// A background session has no terminal of its own. Raise the terminal already attached to it,
// or open a new GNOME Terminal running `claude attach <job id>`.
const CLAUDE_BIN = [path.join(HOME, ".local", "bin", "claude")].find((f) => fs.existsSync(f)) || "claude";
function attachedPid(id) {
  for (const d of (() => { try { return fs.readdirSync("/proc"); } catch { return []; } })()) {
    if (!/^\d+$/.test(d)) continue;
    let argv;
    try { argv = fs.readFileSync(`/proc/${d}/cmdline`, "utf8").split("\0"); } catch { continue; }
    const at = argv.indexOf("attach");
    if (at >= 0 && argv[at + 1] === id) return d;
  }
  return null;
}
const lastAttach = new Map(); // job id -> when a terminal was last opened, so a double click opens only one
function openBackground(pet) {
  const id = String(pet.reg.jobId || pet.reg.sessionId || "");
  if (!/^[\w.-]{1,80}$/.test(id)) return;
  const pid = attachedPid(id);
  if (pid) {
    execFile("python3", [path.join(__dirname, "focus.py"), pid, pet.reg.name || ""], { timeout: 8000 }, () => {});
    return;
  }
  if (Date.now() - (lastAttach.get(id) || 0) < 4000) return;
  lastAttach.set(id, Date.now());
  execFile("gnome-terminal", ["--working-directory", pet.reg.cwd || HOME, "--", CLAUDE_BIN, "attach", id], { timeout: 8000 }, (err) => {
    if (err) console.error(`attach ${id}:`, err.message);
  });
}

const bgId = (pet) => {
  const id = String(pet.reg.jobId || pet.reg.sessionId || "");
  return /^[\w.-]{1,80}$/.test(id) ? id : null;
};
/** Right-click items for a background session: its recent output, stop it, remove it from the list. */
function backgroundItems(pet) {
  const id = bgId(pet);
  if (!id) return [];
  const name = pet.payload.name;
  const ask = (message, detail, button) =>
    dialog.showMessageBox({ type: "question", buttons: [button, "Cancel"], defaultId: 1, cancelId: 1, message, detail }).then((r) => r.response === 0);
  const tell = (title, err, out) =>
    toast(["-a", "Session pets", ...NOTIFY_ICON, title, String(err ? (out || err.message) : out || "").trim().slice(0, 300)], () => {});
  return [
    {
      id: "logs",
      label: "Show its recent output",
      click: () => showOutput(id, name),
    },
    {
      id: "stop",
      label: "Stop this session…",
      click: async () => {
        if (!(await ask(`Stop ${name}?`, "Its conversation is kept; click the pet later to continue it.", "Stop"))) return;
        execFile(CLAUDE_BIN, ["stop", id], { timeout: 30000 }, (err, out, errOut) => tell(err ? `Could not stop ${name}` : `${name} stopped`, err, errOut || out));
      },
    },
    {
      label: "Remove from the list…",
      click: async () => {
        if (!(await ask(`Remove ${name} from the list?`, "Claude Code removes it only if that is safe (it refuses when its worktree has unpushed work). Its conversation stays in claude --resume.", "Remove"))) return;
        execFile(CLAUDE_BIN, ["rm", id], { timeout: 30000 }, (err, out, errOut) => tell(err ? `Could not remove ${name}` : `${name} removed`, err, errOut || out));
      },
    },
  ];
}
/** Clicking the group: `claude agents` lists every background session, to open any of them. */
function openAgentList() {
  execFile("gnome-terminal", ["--title", "Claude sessions", "--", CLAUDE_BIN, "agents"], { timeout: 8000 }, () => {});
}

/** The pet, and the subagent if it was a subagent's window, that sent a message. */
function ownerOf(event) {
  for (const pet of pets.values()) {
    if (pet.win.webContents === event.sender) return { pet, kid: null };
    for (const kid of pet.kids.values()) if (kid.win.webContents === event.sender) return { pet, kid };
  }
  return { pet: null, kid: null, group: group && !group.win.isDestroyed() && group.win.webContents === event.sender };
}

// ---------- messages from the pet windows ----------
const drags = new Map();
ipcMain.on("drag", (event, { phase, x, y }) => {
  const { pet, kid, group: isGroup } = ownerOf(event);
  const win = isGroup ? group.win : kid ? kid.win : pet && pet.win;
  if (!win || win.isDestroyed()) return;
  if (phase === "start") {
    const [wx, wy] = win.getPosition();
    drags.set(win, { wx, wy, x, y });
  } else if (phase === "move" && drags.has(win)) {
    const d = drags.get(win);
    win.setPosition(Math.round(d.wx + x - d.x), Math.round(d.wy + y - d.y));
    if (pet && !kid) placeKids(pet); // the subagents come along on their cables
    drawCables();
  } else if (phase === "end" && drags.delete(win)) {
    if (isGroup) {
      const [gx, gy] = win.getPosition();
      settings.positions.group = { x: gx, y: gy };
      if (group) group.dragged = true;
    } else if (kid) {
      const [px, py] = pet.win.getPosition();
      const [kx, ky] = kid.win.getPosition();
      kid.offset = { dx: kx - px, dy: ky - py };
      settings.kidSpots[pet.posKey] = { ...(settings.kidSpots[pet.posKey] || {}), [kid.slot]: kid.offset };
    } else {
      const [px, py] = pet.win.getPosition();
      settings.positions[pet.posKey] = { x: px, y: py };
      pet.dragged = true;
    }
    saveSettings();
    drawCables();
  }
});

ipcMain.on("shape", (event, rects) => {
  const { pet, kid, group: isGroup } = ownerOf(event);
  const win = isGroup ? group.win : kid ? kid.win : pet && pet.win;
  if (!win || win.isDestroyed() || !Array.isArray(rects) || !rects.length) return;
  try {
    win.setShape(rects); // clicks outside the robot pass through to the desktop
  } catch {}
});

// Where the robot's body is inside its window, so cables plug into it.
ipcMain.on("socket", (event, rect) => {
  const { pet, kid } = ownerOf(event);
  if (!pet || !rect) return;
  (kid || pet).sock = rect;
  drawCables();
});

// A click on a robot: bring its session's terminal to the front. On the group: show every pet for a minute.
ipcMain.on("act", (event, what) => {
  const { pet } = ownerOf(event);
  if (!pet || !pet.reg || pet.reg.demo) return;
  if (what === "open") {
    focusTerminal(pet);
    if (bundleOpen()) closeBundle();
    return;
  }
  if (pet.reg.kind !== "bg") return;
  const item = backgroundItems(pet).find((i) => i.id === what);
  if (item) item.click();
});

/** Super+Alt+N: open the session that has waited for you longest. */
function openNextWaiting() {
  const waiting = [...pets.values()].filter((p) => p.payload && p.payload.state === "needs" && p.reg && !p.reg.demo).sort((a, b) => (a.payload.since || 0) - (b.payload.since || 0));
  if (waiting.length) return focusTerminal(waiting[0]);
  toast(["-a", "Session pets", ...NOTIFY_ICON, "Nothing is waiting for you"], () => {});
}

ipcMain.on("focus", (event) => {
  const { pet, group: isGroup } = ownerOf(event);
  if (isGroup) {
    if (settings.bundle !== false) return bundleOpen() ? closeBundle() : openBundle();
    if (group.members.some((m) => { const p = pets.get(m.key); return p && p.reg && p.reg.kind === "bg"; })) return openAgentList();
    expandUntil = Date.now() + 60_000;
    crowd();
    setTimeout(crowd, 60_500);
    return;
  }
  focusTerminal(pet);
  if (bundleOpen()) closeBundle(); // picked one: the rest fold back
});

// Allow / Deny clicked on a pet: report.py is waiting for this file.
// A question's option, too: report.py hands it to Claude as the answer.
function writeAnswer(pet, id, reply) {
  const ask = pet && pet.payload.ask;
  if (!ask || ask.id !== id || !/^[\w.-]+$/.test(ask.id) || !reply) return false;
  let out;
  if (ask.question) {
    if (!ask.question.opts.includes(reply.answer)) return false;
    out = { answer: reply.answer };
  } else {
    if (!["allow", "deny"].includes(reply.behavior)) return false;
    out = { behavior: reply.behavior };
  }
  try {
    fs.mkdirSync(ANSWER_DIR, { recursive: true });
    const file = path.join(ANSWER_DIR, `${ask.id}.json`);
    fs.writeFileSync(file + ".tmp", JSON.stringify({ ...out, at: Date.now() / 1000 }));
    fs.renameSync(file + ".tmp", file);
    return true;
  } catch {
    return false;
  }
}
ipcMain.on("answer", (event, msg) => {
  const { pet } = ownerOf(event);
  if (msg) writeAnswer(pet, msg.id, msg);
});

// The files a session changed this turn: a menu, each one opens in VS Code.
ipcMain.on("files", (event) => {
  const { pet } = ownerOf(event);
  if (!pet || !pet.payload.files.length) return;
  const cwd = pet.payload.cwd || "";
  const open = (paths) => execFile("code", ["--goto", ...paths.filter((p) => path.isAbsolute(p) && fs.existsSync(p))], { timeout: 10000 }, () => {});
  const files = pet.payload.files;
  Menu.buildFromTemplate([
    { label: `Changed this turn: ${files.length} file${files.length === 1 ? "" : "s"}`, enabled: false },
    ...files.slice(0, 25).map((f) => ({
      label: `${cwd && f.path.startsWith(cwd + "/") ? f.path.slice(cwd.length + 1) : f.path}${f.n > 1 ? `  (${f.n} edits)` : ""}`,
      click: () => open([f.path]),
    })),
    ...(files.length > 25 ? [{ label: `and ${files.length - 25} more`, enabled: false }] : []),
    { type: "separator" },
    { label: "Open all in VS Code", click: () => open(files.map((f) => f.path)) },
  ]).popup({ window: pet.win });
});

// "Factory Videos needs you", spoken (sound setting "voice"); not more than once in 20 seconds per pet.
ipcMain.on("say", (event) => {
  const { pet } = ownerOf(event);
  if (!pet || muted() || Date.now() - (pet.saidAt || 0) < 20_000) return;
  pet.saidAt = Date.now();
  execFile("spd-say", ["--wait", `${pet.payload.name} needs you`], { timeout: 15000 }, () => {});
});

// ---------- answer from the keyboard: Super+Alt+A opens the oldest waiting permission ----------
let askWin = null; // { win, id }
function oldestAsk() {
  const all = [...pets.values()].filter((p) => p.payload && p.payload.ask).map((p) => ({ pet: p, ask: p.payload.ask }));
  all.sort((a, b) => (a.ask.at || 0) - (b.ask.at || 0));
  return all.length ? { ...all[0], more: all.length - 1 + all.reduce((n, x) => n + (x.ask.more || 0), 0) } : null;
}
function raise(win) {
  try {
    const xid = win.getNativeWindowHandle().readUInt32LE(0);
    execFile("python3", [path.join(__dirname, "focus.py"), "--window", String(xid)], { timeout: 4000 }, () => {});
  } catch {}
}
function showAsk() {
  const next = oldestAsk();
  if (!next) {
    closeAskWindow();
    return;
  }
  askWin.id = next.ask.id;
  askWin.pet = next.pet;
  askWin.win.webContents.send("ask", { ...next.ask, name: next.pet.payload.name, more: next.more });
}
function openAskWindow() {
  if (!oldestAsk()) {
    toast(["-a", "Session pets", ...NOTIFY_ICON, "Nothing is waiting for you"], () => {});
    return;
  }
  if (askWin && !askWin.win.isDestroyed()) {
    showAsk();
    askWin.win.show();
    raise(askWin.win);
    return;
  }
  const d = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  const win = new BrowserWindow({
    width: 540, height: 330, x: Math.round(d.x + (d.width - 540) / 2), y: Math.round(d.y + d.height * 0.28),
    title: "Session pets: answer", alwaysOnTop: true, resizable: false, minimizable: false, maximizable: false, show: false,
    autoHideMenuBar: true, icon: path.join(__dirname, "icon.png"),
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false },
  });
  askWin = { win, id: null, pet: null };
  win.loadFile("askwin.html");
  win.webContents.once("did-finish-load", () => {
    showAsk();
    win.show();
    win.focus();
    raise(win);
  });
  win.on("closed", () => { askWin = null; });
}
function closeAskWindow() {
  if (askWin && !askWin.win.isDestroyed()) askWin.win.close();
  askWin = null;
}
/** The shown permission was answered elsewhere: show the next one, or close. */
function refreshAskWindow() {
  if (!askWin || askWin.win.isDestroyed() || !askWin.id) return;
  const still = [...pets.values()].some((p) => p.payload.ask && p.payload.ask.id === askWin.id);
  if (!still) showAsk();
}
ipcMain.on("ask-reply", (event, { id, reply } = {}) => {
  if (!askWin || event.sender !== askWin.win.webContents) return;
  if (!id) return closeAskWindow();
  if (id === askWin.id) writeAnswer(askWin.pet, id, reply);
  askWin.id = null;
  setTimeout(() => askWin && !askWin.win.isDestroyed() && showAsk(), 700); // the next one, once the hook has moved on
});

// ---------- your day ----------
const stats = createStats(DAYS_DIR);
let reportWin = null;
function openReport() {
  if (reportWin && !reportWin.isDestroyed()) {
    reportWin.show();
    raise(reportWin);
    return;
  }
  reportWin = new BrowserWindow({
    width: 760, height: 640, title: "Session pets: your day", autoHideMenuBar: true, icon: path.join(__dirname, "icon.png"),
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false },
  });
  reportWin.loadFile("report.html");
  reportWin.on("closed", () => { reportWin = null; });
}
ipcMain.handle("days", () => {
  const today = require("./stats.js").dateOf();
  const all = new Set([today, ...stats.dates(), ...Done.dates()]);
  return [...all].sort().reverse();
});
// "What got done": background sessions that finished that day (done.js)
// The Output button: `claude logs` gives the session's screen as it was drawn (cursor moves and clears, which a pager
// shows as ^M and words run together), so it is replayed into plain text first and that is what the terminal shows.
const Screen = require("./screen");
function showOutput(id, name) {
  execFile(CLAUDE_BIN, ["logs", id], { maxBuffer: 64 * 1024 * 1024, encoding: "utf8" }, (err, out) => {
    const text = err && !out ? "" : Screen.render(out || "");
    if (!text) {
      toast(["-a", "Session pets", ...NOTIFY_ICON, `${name}: no output yet`,
        String(err ? err.message : "This session has not shown anything yet.").trim().slice(0, 300)], () => {});
      return;
    }
    const dir = path.join(os.tmpdir(), `session-pets-${process.getuid ? process.getuid() : "u"}`);
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const file = path.join(dir, `output-${String(id).replace(/[^\w.-]/g, "_")}.txt`);
    fs.writeFileSync(file, `${name}: recent output\n\n${text}\n`, { mode: 0o600 });
    execFile("gnome-terminal", ["--title", `${name}: recent output`, "--", "less", "+G", file], () => {});
  });
}

const Done = require("./done");
ipcMain.handle("done", (_e, date) => (/^\d{4}-\d\d-\d\d$/.test(String(date)) ? Done.doneOn(date) : []));
ipcMain.handle("done-copy", (_e, date) => {
  if (!/^\d{4}-\d\d-\d\d$/.test(String(date))) return false;
  clipboard.writeText(Done.asText(date, Done.doneOn(date)));
  return true;
});
ipcMain.on("open-link", (_e, url) => {
  if (/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/\d+$/.test(String(url))) shell.openExternal(String(url));
});
ipcMain.handle("day", (_e, date) => (/^\d{4}-\d\d-\d\d$/.test(String(date)) ? stats.report(date) : null));

// ---------- phone alerts: a session needs you and you have been away ----------
let phoneWin = null;
const sentAway = new Set(); // pet key + the moment it started waiting: one message each
// ---------- New Claude session: the dock icon, its window and the tray item (see launcher.js) ----------
const Launcher = require("./launcher");
const launcher = Launcher({
  claudeBin: CLAUDE_BIN,
  appDir: __dirname,
  notify: (title, body) => toast(["-a", "Session pets", ...NOTIFY_ICON, title, body], () => {}),
});
// ---------- the Claude Code login: warn before it runs out (login.js) ----------
const Login = require("./login");
const loginWatch = Login({ claudeBin: CLAUDE_BIN, onChange: (lv) => { loginNotice(lv); updateTray(); } });
// Renew login: a terminal runs `claude auth login` and stays open to show how it went (when the browser is still signed
// in, it is over in a second). The login is checked again every 5 s for 3 minutes, so the warning goes as soon as it
// is renewed, with a notification saying until when.
let loginPoll = null;
function openLogin() {
  const script = '"$0" auth login; echo; echo "You can close this window (press any key)."; read -r -n 1 -s';
  execFile("gnome-terminal", ["--title", "Claude login", "--working-directory", HOME, "--", "bash", "-c", script, CLAUDE_BIN], { timeout: 8000 }, () => {});
  clearInterval(loginPoll);
  const until = Date.now() + 3 * 60_000;
  loginPoll = setInterval(() => {
    if (Date.now() > until) return clearInterval(loginPoll);
    loginWatch.check();
    if (loginWatch.level()) return;
    clearInterval(loginPoll);
    const exp = loginWatch.expires && loginWatch.expires();
    const when = exp ? new Date(exp).toLocaleString([], { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";
    toast(["-a", "Session pets", ...NOTIFY_ICON, "Claude login renewed", when ? `It now runs until ${when}.` : "All good."], () => {});
    updateTray();
  }, 5000);
}
/** One notification per warning level per day, with a Renew button. */
function loginNotice(lv) {
  if (!lv) return;
  const key = `${lv.level}|${require("./stats.js").dateOf()}`;
  if (settings.loginNoticed === key) return;
  settings.loginNoticed = key;
  changed();
  const body = lv.level === "expired" ? "Background sessions cannot run until you log in again." : "Renew it now so background sessions keep running.";
  toast(["-a", "Session pets", "-u", lv.level === "soon" ? "normal" : "critical", ...NOTIFY_ICON, "-A", "renew=Renew login", "--wait", lv.text, body],
    { timeout: 30 * 60_000 }, (err, out) => { if (!err && String(out).trim() === "renew") openLogin(); });
}

let launchWin = null;
function openLaunch() {
  if (launchWin && !launchWin.isDestroyed()) {
    launchWin.show();
    raise(launchWin);
    return;
  }
  launchWin = new BrowserWindow({
    width: 520, height: 430, title: "New Claude session", autoHideMenuBar: true, icon: path.join(__dirname, "icon.png"),
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false },
  });
  launchWin.loadFile("launch.html");
  launchWin.on("closed", () => { launchWin = null; });
}
ipcMain.handle("launch", async (_e, what, data = {}) => {
  if (what === "folders") return { folders: launcher.recentFolders(settings.launchLast), last: settings.launchLast || "", how: settings.launchHow || "bg" };
  if (what === "browse") {
    const r = await dialog.showOpenDialog(launchWin || undefined, { title: "Project folder", properties: ["openDirectory"], defaultPath: settings.launchLast || HOME });
    if (r.canceled || !r.filePaths[0]) return null;
    return { folders: launcher.recentFolders(r.filePaths[0]), picked: r.filePaths[0] };
  }
  if (what === "start") {
    const how = data.how === "open" ? "open" : "bg";
    const r = await launcher.start({ cwd: String(data.cwd || ""), task: String(data.task || ""), how });
    if (r.ok) {
      settings.launchLast = String(data.cwd);
      settings.launchHow = how;
      changed();
      scanSoon();
      setTimeout(() => launcher.writeDesktop(), 3000);
    }
    return r;
  }
  return null;
});
/** The dock icon's requests, from this copy's start or from a second copy (second-instance). */
function handleArgs(argv) {
  const at = (argv || []).find((a) => typeof a === "string" && a.startsWith("--new-session-in="));
  if (at) {
    const cwd = at.slice("--new-session-in=".length);
    launcher.start({ cwd, task: "", how: "open" }).then((r) => {
      if (!r.ok) toast(["-a", "Session pets", ...NOTIFY_ICON, "Could not start a session", r.error || ""], () => {});
      else scanSoon();
    });
    return;
  }
  if ((argv || []).includes("--new-session")) openLaunch();
}
app.on("second-instance", (_e, argv) => handleArgs(argv));

function openPhone() {
  if (phoneWin && !phoneWin.isDestroyed()) {
    phoneWin.show();
    raise(phoneWin);
    return;
  }
  phoneWin = new BrowserWindow({
    width: 600, height: 820, title: "Session pets: phone alerts", autoHideMenuBar: true, icon: path.join(__dirname, "icon.png"),
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false },
  });
  phoneWin.loadFile("phone.html");
  phoneWin.on("closed", () => { phoneWin = null; });
}
function topicUrl(url) {
  try {
    const u = new URL(url);
    return ["https:", "http:"].includes(u.protocol) && u.pathname.length > 1 ? u.toString() : null;
  } catch {
    return null;
  }
}
async function notifyPhone(url, text) {
  try {
    const res = await fetch(url, { method: "POST", body: text, headers: { Title: "Claude Code", Tags: "robot" }, signal: AbortSignal.timeout(8000) });
    return res.ok ? { ok: true } : { ok: false, error: `The server answered ${res.status}.` };
  } catch (err) {
    return { ok: false, error: `Could not reach it: ${err.message}` };
  }
}
/** A new topic nobody can guess (on ntfy.sh, anyone who knows a topic's name can read it). */
function newTopic() {
  const abc = "abcdefghijkmnpqrstuvwxyz23456789";
  const word = Array.from({ length: 20 }, () => abc[require("crypto").randomInt(abc.length)]).join("");
  return `https://ntfy.sh/pets-${word.slice(0, 5)}-${word.slice(5, 10)}-${word.slice(10, 15)}-${word.slice(15)}`;
}
/** What the phone needs to subscribe: an ntfy:// link for the Android app (scanning it opens the app and
 *  subscribes), the web address for an iPhone (its app cannot open ntfy:// links), and both as QR codes. */
function phoneLinks(url) {
  const u = url && topicUrl(url) ? new URL(url) : null;
  if (!u) return null;
  const QR = require("./qr");
  const topic = u.pathname.replace(/^\/+|\/+$/g, "");
  const android = `ntfy://${u.host}/${topic}?display=${encodeURIComponent("Session pets")}${u.protocol === "http:" ? "&secure=false" : ""}`;
  const web = `${u.protocol}//${u.host}/${topic}`;
  return { topic, server: `${u.protocol}//${u.host}`, android, web, qrAndroid: QR.svg(android, 232), qrWeb: QR.svg(web, 232) };
}
const phoneState = () => ({ ...settings.phone, links: phoneLinks(settings.phone.url) });
const phoneOptions = (data) => ({
  after: [2, 5, 10, 20].includes(data.after) ? data.after : settings.phone.after || 5,
  done: data.done === undefined ? settings.phone.done !== false : data.done !== false,
});
ipcMain.handle("phone", async (_e, what, data = {}) => {
  if (what === "get") return phoneState();
  if (what === "create") {
    // one click: a fresh private topic, saved and switched on, with the QR codes to subscribe from the phone
    settings.phone = { url: newTopic(), ...phoneOptions(data) };
    changed();
    updateTray();
    return { ok: true, ...phoneState() };
  }
  if (what === "options") {
    settings.phone = { ...settings.phone, ...phoneOptions(data) };
    changed();
    return { ok: true, ...phoneState() };
  }
  const url = String(data.url || "");
  if (url && !topicUrl(url)) return { ok: false, error: "That is not a topic address, e.g. https://ntfy.sh/your-topic." };
  if (what === "test") {
    const to = url ? topicUrl(url) : settings.phone.url;
    return to ? notifyPhone(to, "Test from session pets: alerts will look like this.") : { ok: false, error: "Make your phone link first." };
  }
  if (what === "save") {
    settings.phone = { url: url ? topicUrl(url) : "", ...phoneOptions(data) };
    changed();
    updateTray();
    return { ok: true, ...phoneState() };
  }
  return { ok: false, error: "?" };
});
async function checkAway() {
  if (!settings.phone.url || quiet.on) return;
  const real = (p) => p.payload && p.reg && !p.reg.demo && !sentAway.has(`${p.key}|${p.payload.state}|${p.payload.since}`);
  const waiting = [...pets.values()].filter((p) => real(p) && p.payload.state === "needs");
  const finished = settings.phone.done !== false ? [...pets.values()].filter((p) => real(p) && p.payload.state === "done") : [];
  if (!waiting.length && !finished.length) return;
  const out = await run("gdbus", ["call", "--session", "--dest", "org.gnome.Mutter.IdleMonitor", "--object-path", "/org/gnome/Mutter/IdleMonitor/Core", "--method", "org.gnome.Mutter.IdleMonitor.GetIdletime"]);
  const idle = Number((/(\d+)/.exec(out) || [])[1] || 0);
  if (idle < settings.phone.after * 60_000) return;
  const awaySince = Date.now() / 1000 - idle / 1000; // only sessions that finished after you left
  for (const p of waiting) {
    sentAway.add(`${p.key}|needs|${p.payload.since}`);
    const what = p.payload.question ? "has a question" : p.payload.tool ? `asks to use ${p.payload.tool}` : "needs you";
    await notifyPhone(settings.phone.url, `${p.payload.name} ${what}`);
  }
  for (const p of finished) {
    sentAway.add(`${p.key}|done|${p.payload.since}`);
    if (Number(p.payload.since) >= awaySince) await notifyPhone(settings.phone.url, `${p.payload.name} is done`);
  }
}

ipcMain.on("menu", (event) => {
  const { pet, kid, group: isGroup } = ownerOf(event);
  if (isGroup) {
    Menu.buildFromTemplate([
      { label: settings.bundle !== false ? "Sessions: click one to open it" : "Resting sessions: click one to open its terminal", enabled: false },
      ...group.members.map((m) => ({ label: `${m.name}: ${m.state}`, click: () => focusTerminal(pets.get(m.key)) })),
      { type: "separator" },
      { label: "Open the list of all sessions", click: openAgentList },
      ...(settings.bundle !== false
        ? [{ label: bundleOpen() ? "Close the bundle" : "Open the bundle", click: () => (bundleOpen() ? closeBundle() : openBundle()) }]
        : [{ label: "Show them for a minute", click: () => { expandUntil = Date.now() + 60_000; crowd(); setTimeout(crowd, 60_500); } },
           { label: "Stop grouping resting sessions", click: () => { settings.group = false; changed(); crowd(); } }]),
      { label: "Keep all pets in one bundle", type: "checkbox", checked: settings.bundle !== false, click: toggleBundle },
    ]).popup({ window: group.win });
    return;
  }
  if (!pet) return;
  if (kid) {
    Menu.buildFromTemplate([
      { label: `${kid.payload.label}  (${kid.payload.type})`, enabled: false },
      { label: `Subagent of ${pet.payload.name}`, enabled: false },
      { type: "separator" },
      { label: `Open ${pet.payload.name}'s terminal`, click: () => focusTerminal(pet) },
      {
        label: `Move back beside ${pet.payload.name}`,
        click: () => {
          const spots = settings.kidSpots[pet.posKey];
          if (spots) delete spots[kid.slot];
          saveSettings();
          kid.offset = defaultSpot(pet, kid.slot);
          placeKids(pet);
          drawCables();
        },
      },
      { type: "separator" },
      { label: "Quit session pets", click: () => app.quit() },
    ]).popup({ window: kid.win });
    return;
  }
  const project = pet.payload.project || pet.payload.name;
  const look = lookFor(pet.key, project);
  const proj = projects[project] || {};
  const setProject = (patch) => {
    projects[project] = { ...(projects[project] || {}), ...patch };
    for (const k of Object.keys(projects[project])) if (projects[project][k] == null) delete projects[project][k];
    if (!Object.keys(projects[project]).length) delete projects[project];
    saveProjects();
    sendAll();
  };
  Menu.buildFromTemplate([
    { label: `${pet.payload.name}  (${pet.payload.cwd || project})`, enabled: false },
    { label: "Open its terminal", click: () => focusTerminal(pet), enabled: Boolean(pet.reg && !pet.reg.demo) },
    ...(pet.reg && pet.reg.kind === "bg" && !pet.reg.demo ? backgroundItems(pet) : []),
    { type: "separator" },
    {
      label: `Colour for ${project}`,
      submenu: [
        { label: "Automatic", type: "radio", checked: !proj.colour, click: () => setProject({ colour: null }) },
        ...Object.entries(PROJECT_COLOURS).map(([name, c]) => ({ label: name, type: "radio", checked: proj.colour === c, click: () => setProject({ colour: c }) })),
      ],
    },
    {
      label: "Whose session is this?",
      enabled: people().length > 0 && !proj.robot,
      submenu: [
        ...people().map((who) => ({
          label: who.name,
          type: "radio",
          checked: settings.assign[pet.key] === who.id,
          click: () => {
            settings.assign[pet.key] = who.id;
            saveSettings();
            send(pet);
          },
        })),
        { type: "separator" },
        {
          label: "Nobody: a robot",
          type: "radio",
          checked: !people().some((who) => who.id === settings.assign[pet.key]),
          click: () => {
            if (people().some((who) => who.id === settings.assign[pet.key])) delete settings.assign[pet.key];
            robotFor(pet.key);
            send(pet);
          },
        },
      ],
    },
    {
      label: `Swap for another (now ${look.name})`,
      enabled: pool().length > 1 && !proj.robot && pool().some((r) => r.id === look.id),
      click: () => {
        const old = settings.assign[pet.key];
        for (let i = 0; i < 8 && settings.assign[pet.key] === old; i++) {
          delete settings.assign[pet.key];
          robotFor(pet.key);
        }
        send(pet);
      },
    },
    {
      label: `Always use ${look.name} for ${project}`,
      type: "checkbox",
      checked: Boolean(proj.robot),
      click: () => setProject({ robot: proj.robot ? null : look.id }),
    },
    {
      label: `Accessory for ${project}`,
      submenu: Object.entries(Robots.PARTS.acc).map(([id, name]) => ({
        label: name,
        type: "radio",
        checked: (proj.acc || "none") === id,
        click: () => setProject({ acc: id === "none" ? null : id }),
      })),
    },
    { type: "separator" },
    {
      label: "Hide until it changes",
      click: () => {
        pet.hiddenWhile = `${pet.payload.state}|${pet.payload.tool}`;
        hidePet(pet);
        drawCables();
      },
    },
    {
      label: "Put subagents back beside it",
      enabled: pet.kids.size > 0 || Boolean(settings.kidSpots[pet.posKey]),
      click: () => {
        delete settings.kidSpots[pet.posKey];
        saveSettings();
        for (const kid of pet.kids.values()) kid.offset = defaultSpot(pet, kid.slot);
        placeKids(pet);
        drawCables();
      },
    },
    {
      label: "Move back to its corner",
      enabled: Boolean(settings.positions[pet.posKey]),
      click: () => {
        delete settings.positions[pet.posKey];
        saveSettings();
        const home = slotPosition(pet.slot);
        pet.win.setPosition(home.x, home.y);
        placeKids(pet);
        drawCables();
      },
    },
    { type: "separator" },
    { label: "Session pets", submenu: appMenu() },
  ]).popup({ window: pet.win });
});

// ---------- start ----------
app.whenReady().then(() => {
  loadSettings();
  loadRoster();
  loadProjects();
  createWires();
  createTray();
  try {
    globalShortcut.register("Super+Alt+P", showAll);
    globalShortcut.register("Super+Alt+A", openAskWindow);
    globalShortcut.register("Super+Alt+N", openNextWaiting);
    globalShortcut.register("Super+Alt+C", openLaunch);
    globalShortcut.register("Super+Alt+Q", () => {
      settings.quiet = settings.quiet === "on" ? "auto" : "on";
      changed();
      checkQuiet();
    });
  } catch (err) {
    console.error("shortcuts:", err.message);
  }
  watch(REGISTRY_DIR, scanSoon);
  watch(STATUS_DIR, scanSoon);
  watch(DEMO_DIR, scanSoon);
  watch(ASK_DIR, scanSoon);
  watchFront();
  sweepMeters();
  watch(AGENTS_DIR, scanSoon, { recursive: true });
  let fileTimer = null;
  watch(PETS_DIR, (_event, name) => {
    if (name !== "characters.json" && name !== "projects.json") return;
    clearTimeout(fileTimer);
    fileTimer = setTimeout(() => {
      loadRoster();
      loadProjects();
      sendAll(); // a removed or switched-off robot is replaced on the spot
    }, 150);
  });
  importPacks();
  let packTimer = null;
  try {
    fs.watch(DOWNLOADS_DIR, (_e, name) => {
      if (!name || !PACK_RE.test(String(name))) return;
      clearTimeout(packTimer);
      packTimer = setTimeout(importPacks, 800); // let the browser finish writing it
    });
  } catch {}
  setInterval(importPacks, 30_000);
  setInterval(scan, SCAN_MS); // catches missed watch events, ended sessions and the stale clock
  setInterval(checkQuiet, 5000);
  setInterval(updateTray, 5000);
  setInterval(checkAway, 15000);
  setInterval(() => stats.save(), 60_000);
  setInterval(sweepMeters, 3600_000);
  scan();
  checkQuiet();
  loginWatch.start(); // warn before the Claude login runs out
  launcher.writeDesktop(); // the dock icon and its shortcuts to recent folders
  setInterval(() => launcher.writeDesktop(), 3600_000);
  handleArgs(process.argv);
});

app.on("before-quit", () => { app.isQuitting = true; });
app.on("will-quit", () => {
  globalShortcut.unregisterAll();
  stats.save();
});
app.on("window-all-closed", () => {
  // Stay running with no sessions: the next session brings its pet back.
});

// For testing from an inspector (PETS_DEV=1 ./node_modules/electron/dist/electron . --inspect=9334)
if (process.env.PETS_DEV) global.dev = { pets, settings: () => settings, front: () => front, isSeen, oldestAsk, openAskWindow, openReport, openPhone, notifyPhone, checkAway, stats, meters: () => meters, scan };
