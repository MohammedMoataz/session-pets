// node test-state.js: checks that pets follow the session's real status.
const assert = require("node:assert/strict");
const { derive } = require("./state.js");

const T = 1_800_000_000_000; // ms
const reg = (status, sinceSecAgo, extra = {}) => ({ status, statusUpdatedAt: T - sinceSecAgo * 1000, startedAt: T - 3600_000, ...extra });
const rec = (state, secAgo, extra = {}) => ({ state, at: T / 1000 - secAgo, since: T / 1000 - secAgo, ...extra });
const cases = [];
const t = (name, fn) => cases.push([name, fn]);

t("busy with a running tool shows the tool", () => {
  const v = derive(reg("busy", 30), rec("working", 5, { tool: "Bash", detail: "Run tests" }), T);
  assert.equal(v.state, "working");
  assert.equal(v.tool, "Bash");
});
t("busy between tools is thinking", () => {
  assert.equal(derive(reg("busy", 30), rec("thinking", 2), T).state, "thinking");
});
t("after approving a permission the pet works, not waves", () => {
  // registry flipped waiting -> busy 3s ago; the last hook was the permission request
  const v = derive(reg("busy", 3), rec("needs", 20, { tool: "Bash", detail: "rm -rf dist" }), T);
  assert.equal(v.state, "working");
  assert.equal(v.tool, "Bash");
});
t("interrupted with Esc: registry idle wins over a stale 'working' hook", () => {
  assert.equal(derive(reg("idle", 4), rec("working", 10, { tool: "Bash" }), T).state, "done");
});
t("waiting shows needs with the hook's tool when it is fresh", () => {
  const v = derive(reg("waiting", 2), rec("needs", 2, { tool: "Bash", detail: "npm publish" }), T);
  assert.equal(v.state, "needs");
  assert.equal(v.tool, "Bash");
});
t("waiting without a fresh hook uses the registry's reason", () => {
  const v = derive(reg("waiting", 2, { waitingFor: "input needed" }), rec("working", 300, { tool: "Edit" }), T);
  assert.equal(v.state, "needs");
  assert.equal(v.tool, null);
  assert.equal(v.detail, "input needed");
});
t("hook says needs but registry says busy and no tool: thinking", () => {
  assert.equal(derive(reg("busy", 3), rec("needs", 4, { detail: "waiting" }), T).state, "thinking");
});
t("a session with no hooks yet still follows the registry", () => {
  assert.equal(derive(reg("busy", 5), null, T).state, "thinking");
  assert.equal(derive(reg("idle", 5), null, T).state, "idle");
  assert.equal(derive(reg("waiting", 5), null, T).state, "needs");
});
t("busy with no progress for 12 minutes is stale", () => {
  const v = derive(reg("busy", 900), rec("working", 720, { tool: "Bash" }), T);
  assert.equal(v.state, "stale");
  assert.ok(v.quiet >= 719 && v.quiet <= 721);
});
t("a long tool call that keeps producing hook events is not stale", () => {
  assert.equal(derive(reg("busy", 3600), rec("working", 30, { tool: "Bash" }), T).state, "working");
});
t("a tool record from long before this busy period is not reused", () => {
  assert.equal(derive(reg("busy", 5), rec("working", 3600, { tool: "Bash" }), T).state, "thinking");
});
t("idle after work is done, idle before any prompt is ready", () => {
  assert.equal(derive(reg("idle", 60), rec("done", 60), T).state, "done");
  assert.equal(derive(reg("idle", 60), rec("idle", 60), T).state, "idle");
});
t("no status in the registry falls back to the hooks", () => {
  assert.equal(derive({ startedAt: T }, rec("working", 1, { tool: "Read" }), T).state, "working");
});

t("compacting shows while busy, and ends when the registry goes idle afterwards", () => {
  assert.equal(derive(reg("busy", 30), rec("compacting", 5), T).state, "compacting");
  assert.equal(derive(reg("idle", 3), rec("compacting", 60), T).state, "done");
  assert.equal(derive(reg("idle", 60), rec("compacting", 3), T).state, "compacting"); // manual /compact
});
t("a permission question wins over compacting", () => {
  assert.equal(derive(reg("waiting", 2), rec("compacting", 5), T).state, "needs");
});
t("a compaction record from long ago is not trusted", () => {
  assert.equal(derive(reg("busy", 3000), rec("compacting", 2000), T).state, "stale");
});

let failed = 0;
for (const [name, fn] of cases) {
  try { fn(); console.log("  ok   " + name); } catch (e) { failed++; console.log("  FAIL " + name + "\n       " + e.message.split("\n")[0]); }
}
console.log(failed ? `${failed} failed` : `all ${cases.length} passed`);
process.exit(failed ? 1 : 0);
