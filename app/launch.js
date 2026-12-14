// The "New Claude session" window: pick a project, optionally type the first task, start it.
(() => {
  const $ = (id) => document.getElementById(id);
  const cwd = $("cwd");
  const task = $("task");
  const note = $("note");
  const go = $("go");

  function fill(folders, pick) {
    cwd.innerHTML = "";
    for (const f of folders) {
      const o = document.createElement("option");
      o.value = f.path;
      o.textContent = f.label;
      cwd.appendChild(o);
    }
    if (pick) cwd.value = pick;
  }

  window.pets.launch("folders").then((r) => {
    fill(r.folders, r.last);
    if (r.how === "open") document.querySelector('input[value="open"]').checked = true;
    task.focus();
  });

  $("browse").addEventListener("click", async () => {
    const r = await window.pets.launch("browse");
    if (r && r.folders) fill(r.folders, r.picked);
  });
  $("cancel").addEventListener("click", () => window.close());
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") window.close();
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) $("f").requestSubmit();
  });

  $("f").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!cwd.value) return;
    go.disabled = true;
    note.textContent = "Starting…";
    const how = document.querySelector('input[name="how"]:checked').value;
    const r = await window.pets.launch("start", { cwd: cwd.value, task: task.value.trim(), how });
    if (r && r.ok) return window.close();
    go.disabled = false;
    note.textContent = (r && r.error) || "Could not start it.";
  });
})();
