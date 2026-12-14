// Phone alerts: one button makes a private ntfy topic, turns alerts on and shows a QR code to subscribe from the phone.
(async () => {
  const $ = (id) => document.getElementById(id);
  const say = (t) => { $("note").textContent = t; };
  let state = await window.pets.phone("get");
  let os = "android";

  const STEPS = {
    android: [
      "Install <b>ntfy</b> from Google Play or F-Droid.",
      "Point the phone's camera at this code and tap the link: the ntfy app opens and subscribes.",
      "Tap <b>Send a test</b> below to check it arrives.",
    ],
    iphone: [
      "Install <b>ntfy</b> from the App Store.",
      "In the app, tap <b>+</b> and paste the topic name below (scanning this code opens it in Safari, where you can copy it).",
      "Tap <b>Send a test</b> below to check it arrives.",
    ],
  };

  function show() {
    const links = state.links;
    $("url").value = state.url || "";
    $("after").value = String(state.after || 5);
    $("done").checked = state.done !== false;
    $("state").className = "on" + (links ? "" : " off");
    $("state").lastElementChild.textContent = links ? "Alerts are on" : "Alerts are off";
    $("make").textContent = links ? "Make a new link" : "Make my phone link";
    $("make").className = links ? "" : "pri";
    $("link").hidden = !links;
    if (!links) return;
    // the SVG is drawn by the app itself (qr.js), from the link only
    $("qr").innerHTML = os === "android" ? links.qrAndroid : links.qrWeb;
    $("qr").setAttribute("aria-label", `QR code of ${os === "android" ? links.android : links.web}`);
    $("steps").innerHTML = STEPS[os].map((s) => `<li>${s}</li>`).join("");
    $("topic").textContent = os === "android" ? links.android : links.topic;
    for (const b of document.querySelectorAll("[data-os]")) b.setAttribute("aria-pressed", String(b.dataset.os === os));
  }
  const opts = () => ({ after: Number($("after").value), done: $("done").checked });

  $("make").addEventListener("click", async () => {
    if (state.links && !$("make").dataset.sure) {
      $("make").dataset.sure = "1";
      $("make").textContent = "Sure? The old link stops working";
      setTimeout(() => { delete $("make").dataset.sure; show(); }, 4000);
      return;
    }
    delete $("make").dataset.sure;
    const r = await window.pets.phone("create", opts());
    if (!r.ok) return say(r.error);
    state = r;
    show();
    say("Your link is ready and alerts are on. Scan the code with your phone.");
  });
  for (const b of document.querySelectorAll("[data-os]")) b.addEventListener("click", () => { os = b.dataset.os; show(); });
  $("copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText($("topic").textContent);
      $("copy").textContent = "Copied";
      setTimeout(() => { $("copy").textContent = "Copy"; }, 1500);
    } catch {
      say("Could not copy; select the text and copy it by hand.");
    }
  });
  $("test").addEventListener("click", async () => {
    say("Sending…");
    const r = await window.pets.phone("test", {});
    say(r.ok ? "Sent. It should arrive on your phone in a few seconds." : r.error);
  });
  // the options save by themselves
  for (const id of ["after", "done"]) $(id).addEventListener("change", async () => {
    const r = await window.pets.phone("options", opts());
    if (r.ok) { state = r; say("Saved."); }
  });
  $("f").addEventListener("submit", async (e) => {
    e.preventDefault();
    const r = await window.pets.phone("save", { url: $("url").value.trim(), ...opts() });
    if (!r.ok) return say(r.error);
    state = r;
    show();
    say(r.url ? "Saved. Alerts are on." : "Saved. Alerts are off.");
  });
  show();
})();
