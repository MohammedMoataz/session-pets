// One subagent window: a smaller robot for a subagent of a session, on a cable to its
// main robot. The person can drag it anywhere; the cable follows.
(() => {
  const STATES = ["idle", "thinking", "working", "needs", "done", "stale"];
  const kid = document.getElementById("kid");
  const bub = document.getElementById("kbub");
  const txt = document.getElementById("ktxt");
  const tag = document.getElementById("ktag");
  const char = document.getElementById("kchar");
  let robotJson = "";

  const win = window.petWindow(kid, () => [bub, char, tag], char, {
    onClick: () => window.pets.focus(), // its main session's terminal
  });

  function words(a) {
    if (a.state === "working") return a.tool ? (a.detail ? `${a.tool} · ${a.detail}` : a.tool) : "Working";
    if (a.state === "needs") return a.tool ? `Needs you · allow ${a.tool}?` : "Needs you";
    if (a.state === "done") return "Done";
    return "Thinking…";
  }

  window.pets.onState((a) => {
    const json = JSON.stringify(a.robot || Robots.DEFAULTS[1]);
    if (json !== robotJson) {
      robotJson = json;
      Robots.paint(char, a.robot || Robots.DEFAULTS[1]);
    }
    kid.classList.remove(...STATES);
    kid.classList.add(a.state);
    document.body.classList.toggle("quiet", Boolean(a.quiet));
    setTimeout(win.reshape, 650);
    txt.textContent = words(a);
    tag.textContent = a.label;
    const about = `${a.label}\nSubagent (${a.type}) of ${a.parent}${a.robot ? "\nRobot: " + a.robot.name : ""}`;
    bub.title = a.tool && a.detail ? `${about}\n${a.tool}: ${a.detail}` : about;
    tag.title = about;
    document.title = `Subagent: ${a.label}`;
    win.reshape();
  });
})();
