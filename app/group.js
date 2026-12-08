// The group window: with many sessions, the resting ones (Ready or Done) fold into this one
// robot stack with a count. Click it to show them all for a minute; right-click lists them.
(() => {
  const root = document.getElementById("group");
  const bub = document.getElementById("bub");
  const txt = document.getElementById("txt");
  const tag = document.getElementById("tag");
  const stack = document.getElementById("char");
  let last = "";

  const win = window.petWindow(root, () => [bub, stack, tag], stack, {
    onClick: () => window.pets.focus(), // the app shows every pet for a minute
  });

  window.pets.onState(({ members, quiet }) => {
    const n = members.length;
    txt.textContent = `${n} resting`;
    const list = members.map((m) => `${m.name}: ${m.state === "done" ? "done" : "ready"}`).join("\n");
    bub.title = tag.title = `${list}\nClick to show them for a minute; right-click to open one`;
    document.body.classList.toggle("quiet", Boolean(quiet));
    const key = JSON.stringify(members.slice(0, 3).map((m) => m.robot));
    if (key !== last) {
      last = key;
      stack.innerHTML = "";
      members.slice(0, 3).forEach((m, i) => {
        const el = document.createElement("div");
        el.className = "slot";
        el.style.setProperty("--i", i);
        stack.appendChild(el);
        Robots.paint(el, m.robot);
      });
    }
    win.reshape();
  });
})();
