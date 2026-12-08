// The end-of-day report's numbers: per session, time working and time waiting on you,
// permissions asked, test runs passed and failed, subagents run and files changed.
// Counted from what the app already sees each second, kept in ~/.claude/pets/days/<date>.json.
const fs = require("fs");
const path = require("path");

const pad = (n) => String(n).padStart(2, "0");
const dateOf = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const BUSY = new Set(["working", "thinking", "compacting", "stale"]);
const MAX_STEP = 5; // seconds; a longer gap (the computer slept) is not counted

function createStats(dir) {
  const file = (date) => path.join(dir, `${date}.json`);
  const load = (date) => {
    try {
      const day = JSON.parse(fs.readFileSync(file(date), "utf8"));
      if (day && day.sessions) return day;
    } catch {}
    return { date, sessions: {} };
  };
  let day = load(dateOf());
  let last = Date.now();
  let dirty = false;

  function save() {
    if (!dirty) return;
    try {
      fs.mkdirSync(dir, { recursive: true });
      const tmp = file(day.date) + ".tmp";
      fs.writeFileSync(tmp, JSON.stringify(day));
      fs.renameSync(tmp, file(day.date));
      dirty = false;
    } catch {}
  }

  /** One scan's worth: every pet's payload, keyed by its session id. */
  function tick(payloads) {
    const now = Date.now();
    const step = Math.min(MAX_STEP, (now - last) / 1000);
    last = now;
    if (dateOf() !== day.date) {
      save();
      day = { date: dateOf(), sessions: {} };
    }
    for (const p of payloads) {
      if (!p.sessionId || p.demo) continue;
      const s = (day.sessions[p.sessionId] ||= { name: p.name, project: p.project, busy: 0, waiting: 0, asks: 0, pass: 0, fail: 0, agents: 0, files: [], askIds: [], agentIds: [], reactAt: 0, first: now / 1000 });
      s.name = p.name;
      s.last = now / 1000;
      if (p.state === "needs") s.waiting += step;
      else if (BUSY.has(p.state)) s.busy += step;
      if (p.ask && !s.askIds.includes(p.ask.id)) {
        s.askIds = [...s.askIds, p.ask.id].slice(-40);
        s.asks++;
      }
      if (p.react && p.react.at > s.reactAt) {
        s.reactAt = p.react.at;
        if (p.react.kind === "cheer") s.pass++;
        else s.fail++;
      }
      for (const a of p.agents || []) {
        if (s.agentIds.includes(a.id)) continue;
        s.agentIds = [...s.agentIds, a.id].slice(-100);
        s.agents++;
      }
      for (const f of p.files || []) if (!s.files.includes(f.path)) s.files = [...s.files, f.path].slice(-300);
      dirty = true;
    }
  }

  /** The dates on record, newest first, and one day's numbers without the bookkeeping. */
  function dates() {
    try {
      return fs.readdirSync(dir).filter((f) => /^\d{4}-\d\d-\d\d\.json$/.test(f)).map((f) => f.slice(0, 10)).sort().reverse();
    } catch {
      return [];
    }
  }
  function report(date) {
    if (date === day.date) save();
    const d = date === day.date ? day : load(date);
    const sessions = Object.entries(d.sessions).map(([id, s]) => ({
      id,
      name: s.name,
      project: s.project,
      busy: Math.round(s.busy),
      waiting: Math.round(s.waiting),
      asks: s.asks,
      pass: s.pass,
      fail: s.fail,
      agents: s.agents,
      files: s.files.length,
      first: s.first,
      last: s.last,
    }));
    return { date: d.date, sessions };
  }

  return { tick, save, dates, report };
}

module.exports = { createStats, dateOf };
