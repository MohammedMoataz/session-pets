// Phone alerts settings: the ntfy topic and how long you must be away.
(async () => {
  const $ = (id) => document.getElementById(id);
  const cur = await window.pets.phone("get");
  $("url").value = cur.url || "";
  $("after").value = String(cur.after || 5);
  const say = (t) => { $("note").textContent = t; };
  $("f").addEventListener("submit", async (e) => {
    e.preventDefault();
    const r = await window.pets.phone("save", { url: $("url").value.trim(), after: Number($("after").value) });
    say(r.ok ? (r.url ? "Saved. Alerts are on." : "Saved. Alerts are off.") : r.error);
  });
  $("test").addEventListener("click", async () => {
    say("Sending…");
    const r = await window.pets.phone("test", { url: $("url").value.trim() });
    say(r.ok ? "Sent. It should arrive on your phone in a few seconds." : r.error);
  });
})();
