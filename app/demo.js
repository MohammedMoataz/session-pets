// Preview the pets without real sessions: for about a minute, writes fake session-registry
// entries (into ~/.claude/pets/demo-sessions, never Claude Code's own folder) and hook
// records, cycling through every state, then removes them.
// Run with the app open: npm run demo
const fs = require("fs");
const os = require("os");
const path = require("path");

const PETS = path.join(os.homedir(), ".claude", "pets");
const REG = path.join(PETS, "demo-sessions");
const STATUS = path.join(PETS, "status");
const AGENTS = path.join(PETS, "agents");
const ASKS = path.join(PETS, "asks");
fs.mkdirSync(REG, { recursive: true });
fs.mkdirSync(STATUS, { recursive: true });

const stat = fs.readFileSync("/proc/self/stat", "utf8");
const procStart = stat.slice(stat.lastIndexOf(")") + 2).split(" ")[19];
const sessions = [
  { id: "demo-a", name: "Demo · checkout", cwd: "/demo/shomooly-api" },
  { id: "demo-b", name: "Demo · videos", cwd: "/demo/factory-videos" },
  { id: "demo-c", name: "Demo · dashboard", cwd: "/demo/dashboard" },
];
// [session, registry status, hook state, tool, detail]
const script = [
  [0, "idle", "idle"], [1, "idle", "idle"], [2, "idle", "idle"],
  [0, "busy", "thinking"], [1, "busy", "thinking"],
  ["rec", 0, { tasks: { 1: { s: "completed", t: "Reading the tests" }, 2: { s: "in_progress", t: "Fixing the cart total" }, 3: { s: "pending", t: "Running the suite" } } }],
  [0, "busy", "working", "Bash", "Run the test suite"], [2, "busy", "thinking"],
  ["agent", 0, "x1", "thinking", null, "", "Find checkout tests", "Explore"],
  ["agent", 0, "x2", "thinking", null, "", "Review payment code", "code-reviewer"],
  ["agent", 0, "x1", "working", "Grep", "checkout"],
  ["agent", 0, "x3", "working", "Read", "cart.ts", "Check cart totals", "general-purpose"],
  ["agent", 0, "x2", "working", "Read", "payments.ts"],
  [1, "busy", "working", "Edit", "render.py"], [2, "busy", "working", "Grep", "useAuth"],
  [1, "waiting", "needs", "Bash", "ffmpeg -i out.mp4"],
  ["ask", 1, { tool: "Bash", detail: "Encode the video", full: "ffmpeg -i out.mp4 -c:v libx264 final.mp4" }],
  [2, "busy", "compacting"],
  [0, "busy", "thinking"], [2, "idle", "done"],
  ["agent", 0, "x1", "done"], ["agent", 0, "x3", "done"],
  ["ask", 1, null],
  [1, "busy", null], // approved: the pet goes back to work at once
  ["rec", 0, { react: { kind: "cheer", at: Date.now() / 1000 + 60, what: "Run the test suite" }, tasks: { 1: { s: "completed", t: "" }, 2: { s: "completed", t: "" }, 3: { s: "in_progress", t: "Running the suite" } } }],
  ["agent", 0, "x2", "done"],
  [0, "busy", "working", "Read", "README.md"], [0, "stale"],
  [1, "idle", "done"], [0, "idle", "done"],
];

const write = (file, obj) => {
  fs.writeFileSync(file + ".tmp", JSON.stringify(obj));
  fs.renameSync(file + ".tmp", file);
};
function step(n, status, state, tool = null, detail = "") {
  const s = sessions[n];
  const now = Date.now();
  let since = now;
  if (status === "stale") { status = "busy"; since = now - 12 * 60 * 1000; }
  write(path.join(REG, `${s.id}.json`), {
    pid: process.pid, procStart, sessionId: s.id, cwd: s.cwd, kind: "interactive",
    name: s.name, nameSource: "user", status, startedAt: now - 3600_000, statusUpdatedAt: since, updatedAt: since,
  });
  if (state) {
    write(path.join(STATUS, `${s.id}.json`), {
      session: s.id, state, project: path.basename(s.cwd), cwd: s.cwd, tool, detail,
      event: "demo", pid: process.pid, since: since / 1000, at: since / 1000,
    });
  }
  console.log(`${s.name.padEnd(15)} ${status}${state ? " / " + state : ""}${tool ? " · " + tool : ""}`);
}
function agent(n, id, state, tool = null, detail = "", label, type) {
  const dir = path.join(AGENTS, sessions[n].id);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${id}.json`);
  let prev = {};
  try { prev = JSON.parse(fs.readFileSync(file, "utf8")); } catch {}
  const now = Date.now() / 1000;
  write(file, {
    agent: id, session: sessions[n].id, type: type || prev.type || "agent", label: label || prev.label || type,
    state, tool, detail, since: now, started: prev.started || now, ended: state === "done" ? now : null, at: now,
  });
  console.log(`  subagent ${(label || prev.label || id).padEnd(22)} ${state}${tool ? " · " + tool : ""}`);
}
function patch(n, fields) {
  const file = path.join(STATUS, `${sessions[n].id}.json`);
  let r = {};
  try { r = JSON.parse(fs.readFileSync(file, "utf8")); } catch {}
  if (fields.react) fields.react.at = Date.now() / 1000;
  write(file, { ...r, ...fields });
  console.log(`${sessions[n].name.padEnd(15)} ${Object.keys(fields).join(", ")}`);
}
function ask(n, a) {
  fs.mkdirSync(ASKS, { recursive: true });
  const file = path.join(ASKS, `demo-${sessions[n].id}.json`);
  if (!a) { try { fs.unlinkSync(file); } catch {} console.log(`${sessions[n].name.padEnd(15)} question answered`); return; }
  write(file, { id: `demo-${sessions[n].id}`, session: sessions[n].id, ...a, agent: null, at: Date.now() / 1000, hook_pid: process.pid });
  console.log(`${sessions[n].name.padEnd(15)} asks on the pet: ${a.tool} ${a.full}`);
}
function cleanup() {
  try { fs.unlinkSync(path.join(ASKS, "demo-demo-b.json")); } catch {}
  fs.rmSync(path.join(AGENTS, "demo-a"), { recursive: true, force: true });
  for (const s of sessions) {
    for (const f of [path.join(REG, `${s.id}.json`), path.join(STATUS, `${s.id}.json`)]) {
      try { fs.unlinkSync(f); } catch {}
    }
  }
}
process.on("SIGINT", () => { cleanup(); process.exit(0); });

let i = 0;
const timer = setInterval(() => {
  if (i < script.length) {
    const step0 = script[i++];
    if (step0[0] === "agent") {
      agent(...step0.slice(1));
      return;
    }
    if (step0[0] === "rec") return patch(step0[1], step0[2]);
    if (step0[0] === "ask") return ask(step0[1], step0[2]);
    const [n, status, state, tool, detail] = step0;
    if (status === "stale") {
      const rec = path.join(STATUS, `${sessions[n].id}.json`);
      try {
        const r = JSON.parse(fs.readFileSync(rec, "utf8"));
        write(rec, { ...r, at: r.at - 12 * 60, since: r.since - 12 * 60 });
      } catch {}
      step(n, "stale", null);
    } else step(n, status, state, tool, detail);
  } else if (i++ > script.length + 4) {
    clearInterval(timer);
    console.log("demo over, pets leave");
    cleanup();
  }
}, 2500);
