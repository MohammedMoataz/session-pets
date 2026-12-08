// What a pet should show, from two sources:
//  - reg: Claude Code's own session registry entry (~/.claude/sessions/<pid>.json). Its
//    status (busy | idle | waiting) is what the terminal tab shows, so it is the truth.
//  - rec: the hook record from report.py (~/.claude/pets/status/<session>.json). It only
//    adds detail (which tool, what it does) when it agrees with the registry.
const STALE_AFTER = 10 * 60; // seconds busy with no sign of progress
const APPROVAL_WINDOW = 10 * 60; // a permission asked this long before work resumed still names the tool
const COMPACT_MAX = 15 * 60; // a compaction never takes this long; after it, trust the registry

function derive(reg, rec, nowMs) {
  const now = nowMs / 1000;
  const regSince = (reg.statusUpdatedAt || reg.startedAt || nowMs) / 1000;
  const r = rec && typeof rec === "object" ? rec : null;
  const recAt = r ? Number(r.at) || 0 : 0;
  const out = { state: "idle", tool: null, detail: "", since: regSince, quiet: 0 };

  if (!reg.status) {
    // An older Claude Code without a status in its registry: fall back to the hooks.
    if (r) Object.assign(out, { state: r.state || "idle", tool: r.tool || null, detail: r.detail || "", since: r.since || recAt });
    return out;
  }

  // Compacting the context: a PreCompact hook, and nothing has happened since.
  if (r && r.state === "compacting" && reg.status !== "waiting" && now - recAt < COMPACT_MAX &&
      (reg.status === "busy" || recAt >= regSince - 2)) {
    out.state = "compacting";
    out.since = r.since || recAt;
    return out;
  }

  if (reg.status === "waiting") {
    out.state = "needs";
    if (r && r.state === "needs" && recAt >= regSince - 10) {
      out.tool = r.tool || null;
      out.detail = r.detail || "";
    } else {
      out.detail = reg.waitingFor || "";
    }
    return out;
  }

  if (reg.status === "busy") {
    const toolRunning = r && r.tool && (r.state === "working" || r.state === "needs") && recAt >= regSince - APPROVAL_WINDOW;
    if (toolRunning) {
      out.state = "working";
      out.tool = r.tool;
      out.detail = r.detail || "";
      out.since = Math.max(regSince, recAt);
    } else {
      out.state = "thinking";
    }
    const last = Math.max(regSince, recAt);
    if (now - last > STALE_AFTER) {
      out.state = "stale";
      out.quiet = now - last;
    }
    return out;
  }

  // idle (or anything unknown): the session waits for the person's next prompt.
  out.state = r && r.state && r.state !== "idle" ? "done" : "idle";
  return out;
}

module.exports = { derive, STALE_AFTER };
