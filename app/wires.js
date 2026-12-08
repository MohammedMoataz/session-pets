// The cables between main robots and their subagents. This window takes no clicks;
// the app sizes it to cover the cables and sends their paths in its coordinates.
(() => {
  const svg = document.getElementById("wires");
  const LIGHT = { thinking: "#6f9bff", working: "#f6c344", needs: "#ff3d6e", done: "#3ecf8e" };
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  window.pets.onCables((list) => {
    const parts = [];
    for (const c of list) {
      parts.push(`<path class="cable-edge" d="${c.d}"/><path class="cable" d="${c.d}"/><path class="cable-hl" d="${c.d}"/>`);
      parts.push(`<circle class="plug" cx="${c.to.x}" cy="${c.to.y}" r="3.5"/><circle class="plug" cx="${c.from.x}" cy="${c.from.y}" r="4"/>`);
      const light = LIGHT[c.state];
      if (!calm && light && (c.state === "working" || c.state === "thinking")) {
        // a pulse running back along the cable while the subagent works
        parts.push(`<circle r="3.2" fill="${light}"><animateMotion dur="${c.state === "working" ? 1.1 : 2.2}s" repeatCount="indefinite" path="${c.d}" keyPoints="1;0" keyTimes="0;1" calcMode="linear"/></circle>`);
      }
    }
    svg.innerHTML = parts.join("");
  });
})();
