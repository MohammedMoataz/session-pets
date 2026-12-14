// Phone alerts settings: the ntfy topic and how long you must be away.
(async () => {
  const $ = (id) => document.getElementById(id);
  const cur = await window.pets.phone("get");
  $("url").value = cur.url || "";
  $("after").value = String(cur.after || 5);
  $("done").checked = cur.done !== false;
  // a long random topic name: on ntfy.sh, anyone who knows the name can read its messages
  $("make").addEventListener("click", () => {
    const abc = "abcdefghijkmnpqrstuvwxyz23456789";
    const rnd = crypto.getRandomValues(new Uint32Array(20));
    const word = Array.from(rnd, (n) => abc[n % abc.length]).join("");
    $("url").value = `https://ntfy.sh/pets-${word.slice(0, 5)}-${word.slice(5, 10)}-${word.slice(10, 15)}-${word.slice(15)}`;
    say("Subscribe to this topic in the ntfy app (copy everything after ntfy.sh/), then Save and Send a test.");
  });
  const say = (t) => { $("note").textContent = t; };
  $("f").addEventListener("submit", async (e) => {
    e.preventDefault();
    const r = await window.pets.phone("save", { url: $("url").value.trim(), after: Number($("after").value), done: $("done").checked });
    say(r.ok ? (r.url ? "Saved. Alerts are on." : "Saved. Alerts are off.") : r.error);
  });
  $("test").addEventListener("click", async () => {
    say("Sending…");
    const r = await window.pets.phone("test", { url: $("url").value.trim() });
    say(r.ok ? "Sent. It should arrive on your phone in a few seconds." : r.error);
  });
})();
