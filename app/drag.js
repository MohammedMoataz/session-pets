// Shared by the pet, subagent and group windows: drag to move, click to poke (and opts.onClick), right-click
// for the menu, and tell the app which parts take clicks and where the robot's body is.
window.petWindow = (root, parts, robot, opts = {}) => {
  function reshape() {
    const pad = 6;
    const rects = parts().map((el) => el.getBoundingClientRect()).filter((r) => r.width && r.height).map((r) => ({
      x: Math.max(0, Math.floor(r.left - pad)),
      y: Math.max(0, Math.floor(r.top - pad)),
      width: Math.ceil(r.width + pad * 2),
      height: Math.ceil(r.height + pad * 2),
    }));
    if (rects.length) window.pets.shape(rects); // the rest of the window lets clicks through
    const b = robot.getBoundingClientRect();
    window.pets.socket({ x: b.left, y: b.top, width: b.width, height: b.height });
  }

  let press = null;
  let dragging = false;
  document.addEventListener("mousedown", (e) => {
    if (e.button !== 0 || e.target.closest("button")) return; // buttons are clicked, not dragged
    if (!parts().some((el) => el.contains(e.target))) return;
    press = { x: e.screenX, y: e.screenY };
    dragging = false;
  });
  window.addEventListener("mousemove", (e) => {
    if (!press) return;
    if (!dragging && Math.hypot(e.screenX - press.x, e.screenY - press.y) > 3) {
      dragging = true;
      root.classList.add("dragging");
      window.pets.drag("start", press.x, press.y);
    }
    if (dragging) window.pets.drag("move", e.screenX, e.screenY);
  });
  window.addEventListener("mouseup", (e) => {
    if (!press) return;
    if (dragging) {
      window.pets.drag("end", e.screenX, e.screenY);
      root.classList.remove("dragging");
    } else {
      root.classList.remove("poke");
      void root.offsetWidth;
      root.classList.add("poke");
      setTimeout(() => root.classList.remove("poke"), 450);
      if (opts.onClick) opts.onClick();
    }
    press = null;
    dragging = false;
  });
  window.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    window.pets.menu();
  });
  window.addEventListener("resize", () => requestAnimationFrame(reshape));
  window.pets.onLeave(() => root.classList.add("leaving"));
  setTimeout(() => root.classList.remove("enter"), 600);
  return { reshape: () => requestAnimationFrame(reshape) };
};
