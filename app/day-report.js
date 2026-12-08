// Draws one day's report: totals, then a bar per session (time working, time waiting on you)
// with its counts. Used by the app's "Your day" window and by the artifact page.
(function (root) {
  const CSS = `
.dr{font:14px/1.45 Ubuntu,"Noto Sans",system-ui,sans-serif;color:var(--dr-ink,#2c001e)}
.dr-tot{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 14px;padding:0;list-style:none}
.dr-tot li{background:var(--dr-chip,#f6eef2);border-radius:10px;padding:8px 12px;min-width:92px}
.dr-tot b{display:block;font-size:20px;line-height:1.1}
.dr-tot span{font-size:12px;color:var(--dr-mut,#6b4a5e)}
.dr-key{display:flex;gap:14px;font-size:12px;color:var(--dr-mut,#6b4a5e);margin:0 0 8px}
.dr-key i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:5px;vertical-align:-1px}
.dr-row{display:grid;grid-template-columns:minmax(90px,180px) minmax(0,1fr);gap:4px 12px;align-items:center;padding:8px 0;border-top:1px solid var(--dr-line,#eadde4)}
.dr-name{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dr-bar{display:flex;height:14px;border-radius:7px;background:var(--dr-track,#f1e9ed);overflow:hidden}
.dr-bar .b{background:#6f9bff}.dr-bar .w{background:#ff3d6e}
.dr-meta{grid-column:2;font-size:12px;color:var(--dr-mut,#6b4a5e)}
.dr-none{color:var(--dr-mut,#6b4a5e)}
.b-k{background:#6f9bff}.w-k{background:#ff3d6e}`;

  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const dur = (secs) => {
    const m = Math.round(secs / 60);
    if (m < 1) return secs > 0 ? "under 1 min" : "0 min";
    if (m < 60) return `${m} min`;
    return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min`;
  };
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  function install(doc) {
    if (doc.getElementById("dr-css")) return;
    const st = doc.createElement("style");
    st.id = "dr-css";
    st.textContent = CSS;
    doc.head.appendChild(st);
  }

  function render(el, day) {
    install(el.ownerDocument);
    const ss = ((day && day.sessions) || []).filter((s) => s.busy + s.waiting > 0 || s.asks || s.pass || s.fail).sort((a, b) => b.busy + b.waiting - (a.busy + a.waiting));
    if (!ss.length) {
      el.innerHTML = '<div class="dr"><p class="dr-none">Nothing recorded for this day yet.</p></div>';
      return;
    }
    const sum = (k) => ss.reduce((n, s) => n + (s[k] || 0), 0);
    const max = Math.max(...ss.map((s) => s.busy + s.waiting), 1);
    const tests = sum("pass") + sum("fail");
    el.innerHTML = `<div class="dr">
<ul class="dr-tot">
<li><b>${ss.length}</b><span>${ss.length === 1 ? "session" : "sessions"}</span></li>
<li><b>${dur(sum("busy"))}</b><span>working</span></li>
<li><b>${dur(sum("waiting"))}</b><span>waiting on you</span></li>
<li><b>${sum("asks")}</b><span>permissions asked</span></li>
<li><b>${tests ? `${sum("pass")} / ${tests}` : "0"}</b><span>test runs passed</span></li>
<li><b>${sum("agents")}</b><span>subagents</span></li>
<li><b>${sum("files")}</b><span>files changed</span></li>
</ul>
<div class="dr-key"><span><i class="b-k"></i>Working</span><span><i class="w-k"></i>Waiting on you</span></div>
${ss.map((s) => `<div class="dr-row">
<div class="dr-name" title="${esc(s.project)}">${esc(s.name)}</div>
<div class="dr-bar" role="img" aria-label="${esc(`${dur(s.busy)} working, ${dur(s.waiting)} waiting`)}"><span class="b" style="width:${(s.busy / max) * 100}%"></span><span class="w" style="width:${(s.waiting / max) * 100}%"></span></div>
<div class="dr-meta">${esc([`${dur(s.busy)} working`, `${dur(s.waiting)} waiting`, plural(s.asks, "permission", "permissions"), s.pass + s.fail ? `tests ${s.pass} passed, ${s.fail} failed` : "", s.agents ? plural(s.agents, "subagent", "subagents") : "", s.files ? plural(s.files, "file", "files") : ""].filter(Boolean).join(" · "))}</div>
</div>`).join("")}
</div>`;
  }

  const api = { render, dur };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.DayReport = api;
})(typeof window !== "undefined" ? window : globalThis);
