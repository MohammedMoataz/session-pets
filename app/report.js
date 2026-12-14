// "Your day" window: pick a date, see that day's report and what background sessions got done.
(async () => {
  const sel = document.getElementById("date");
  const out = document.getElementById("out");
  const doneEl = document.getElementById("done");
  const copy = document.getElementById("copy");
  const fmt = (d) => new Date(d + "T12:00:00").toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };

  // (the text comes from the sessions: always set as text, never as HTML)
  function renderDone(groups) {
    doneEl.textContent = "";
    copy.disabled = !groups.length;
    if (!groups.length) return doneEl.appendChild(el("p", "dnone", "No background session finished this day."));
    for (const g of groups) {
      doneEl.appendChild(el("div", "dg", `${g.project} · ${g.items.length}`));
      for (const it of g.items) {
        const row = el("div", "di");
        row.appendChild(el("span", "t", new Date(it.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })));
        const name = el("span", "n", it.name);
        if (it.state !== "done") name.appendChild(el("span", "st", it.state));
        row.appendChild(name);
        if (it.text) row.appendChild(el("span", "x", it.text));
        if (it.prs.length) {
          const p = el("span", "p");
          for (const pr of it.prs) {
            const b = el("button", "", `PR #${pr.n}`);
            b.type = "button";
            b.title = pr.url;
            b.addEventListener("click", () => window.pets.openLink(pr.url));
            p.appendChild(b);
          }
          row.appendChild(p);
        }
        doneEl.appendChild(row);
      }
    }
  }

  async function show() {
    DayReport.render(out, await window.pets.day(sel.value));
    renderDone(await window.pets.done(sel.value));
  }
  copy.addEventListener("click", async () => {
    if (await window.pets.doneCopy(sel.value)) {
      copy.textContent = "Copied";
      setTimeout(() => (copy.textContent = "Copy as text"), 1500);
    }
  });
  const dates = await window.pets.days();
  sel.innerHTML = dates.map((d) => `<option value="${d}">${fmt(d)}</option>`).join("");
  sel.addEventListener("change", show);
  await show();
  setInterval(show, 60_000);
})();
