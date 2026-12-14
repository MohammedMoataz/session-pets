// "What got done": the background sessions that finished on a day, with Claude's one-line result and the
// pull requests they opened. Read from Claude Code's own job records, ~/.claude/jobs/<id>/state.json
// (name, cwd, state, detail = the result line, children = linked PRs, lastTerminalAt = when it finished).
const fs = require("fs");
const os = require("os");
const path = require("path");

const JOBS = path.join(os.homedir(), ".claude", "jobs");
const pad = (n) => String(n).padStart(2, "0");
const dateOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** [{ project, items: [{ name, state, at, text, prs: [{ n, url }] }] }], projects with the most work first. */
function doneOn(date) {
  const items = [];
  let dirs = [];
  try {
    dirs = fs.readdirSync(JOBS);
  } catch {
    return [];
  }
  for (const d of dirs) {
    let s;
    try {
      s = JSON.parse(fs.readFileSync(path.join(JOBS, d, "state.json"), "utf8"));
    } catch {
      continue;
    }
    const end = Date.parse(s.lastTerminalAt || "");
    if (!end || dateOf(new Date(end)) !== date) continue;
    if (!["done", "failed", "error", "stopped", "blocked"].includes(String(s.state))) continue;
    const prs = (Array.isArray(s.children) ? s.children : [])
      .filter((c) => c && c.kind === "pr" && /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/\d+$/.test(String(c.href)))
      .map((c) => ({ n: String(c.href).split("/").pop(), url: String(c.href) }));
    const result = s.output && typeof s.output.result === "string" ? s.output.result : "";
    const text = String(s.detail || result || "").replace(/\s+/g, " ").trim();
    items.push({
      project: path.basename(String(s.originCwd || s.cwd || "")) || "~",
      name: String(s.name || d).slice(0, 80),
      state: String(s.state),
      at: end,
      text: text.length > 260 ? text.slice(0, 257) + "…" : text,
      prs,
    });
  }
  const by = new Map();
  for (const it of items.sort((a, b) => a.at - b.at)) {
    if (!by.has(it.project)) by.set(it.project, []);
    by.get(it.project).push(it);
  }
  return [...by.entries()].map(([project, list]) => ({ project, items: list })).sort((a, b) => b.items.length - a.items.length);
}

/** The same as plain text, ready to paste into a standup or a report. */
function asText(date, groups) {
  const when = new Date(date + "T12:00:00").toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
  const lines = [`What got done · ${when}`];
  for (const g of groups) {
    lines.push("", g.project);
    for (const it of g.items) {
      const prs = it.prs.length ? ` (${it.prs.map((p) => p.url).join(", ")})` : "";
      lines.push(`- ${it.name}${it.state === "done" ? "" : ` [${it.state}]`}: ${it.text}${prs}`);
    }
  }
  return lines.join("\n");
}

module.exports = { doneOn, asText, dates: () => {
  const out = new Set();
  try {
    for (const d of fs.readdirSync(JOBS)) {
      try {
        const s = JSON.parse(fs.readFileSync(path.join(JOBS, d, "state.json"), "utf8"));
        const end = Date.parse(s.lastTerminalAt || "");
        if (end) out.add(dateOf(new Date(end)));
      } catch {}
    }
  } catch {}
  return [...out];
} };
