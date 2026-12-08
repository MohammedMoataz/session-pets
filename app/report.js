// "Your day" window: pick a date, see that day's report.
(async () => {
  const sel = document.getElementById("date");
  const out = document.getElementById("out");
  const fmt = (d) => new Date(d + "T12:00:00").toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
  async function show() {
    DayReport.render(out, await window.pets.day(sel.value));
  }
  const dates = await window.pets.days();
  sel.innerHTML = dates.map((d) => `<option value="${d}">${fmt(d)}</option>`).join("");
  sel.addEventListener("change", show);
  await show();
  setInterval(show, 60_000);
})();
