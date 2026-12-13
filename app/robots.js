/* Session pets: the robot builder. One source for the desktop app and the artifact page.
 * A robot is a spec (every field optional, see clean()):
 *   parts:   body, eyes, move, arms, acc (accessory), lids (expression)
 *   shape:   bw, bh (body width and height, %), hs (head size, %), es (eye size, %), ant (antenna height, %)
 *   finish:  material (paint | steel | chrome | plastic), gloss (0-100), wear (0-100), marks, stencil, rivets
 *   colours: c1 (body), c2 (trim), c3 (frame and joints), eye (eyes and lights)
 * Robots.paint(el, spec) draws it into el; the state class on an ancestor with class "rb"
 * (idle, thinking, working, needs, done, stale, compacting) sets its face, beacon light and motion;
 * extra classes: sleep (dozing), cheer and wince (a moment's reaction to a test run). */
(function (root) {
  const PARTS = {
    body: { box: "Box", egg: "Egg", barrel: "Barrel", dome: "Dome", hopper: "Hopper", teardrop: "Teardrop" },
    eyes: { binocular: "Camera eyes", visor: "Visor", single: "Cyclops lens", screen: "Screen face", slot: "Scanner slot", porthole: "Porthole" },
    move: { treads: "Treads", wheel: "Wheel", hover: "Hover", legs: "Legs" },
    arms: { claw: "Claws", stub: "Stubby arms", fins: "Floating fins", none: "No arms" },
    acc: { none: "Nothing on", hardhat: "Hard hat", reel: "Film reel", cap: "Cap", phones: "Headphones", bow: "Bow", flower: "Flower" },
    lids: { none: "Open", sleepy: "Sleepy", stern: "Determined", curious: "Curious" },
    material: { paint: "Painted metal", steel: "Brushed steel", chrome: "Chrome", plastic: "Plastic" },
    marks: { none: "No markings", hazard: "Hazard stripes", stripe: "Racing stripe", band: "Belly band" },
  };
  /** Number fields: [min, max, default]. */
  const RANGES = {
    bw: [80, 125, 100], bh: [80, 125, 100], hs: [80, 130, 100], es: [70, 140, 100], ant: [40, 170, 100],
    gloss: [0, 100, 55], wear: [0, 100, 10],
  };
  const PALETTE = {
    c1: ["#d9a33a", "#8a9a5b", "#3f9e9a", "#d9573b", "#6aa7d8", "#e8e4dc", "#c07a46", "#a99bd6", "#8fd1b5", "#7b8794"],
    c2: ["#f2c14e", "#e95420", "#3a3440", "#9fd8ff", "#e8e4dc", "#2f6f6b"],
    c3: ["#2f2a33", "#3b3f45", "#4a3b2c", "#23303a"],
    eye: ["#7fe7ff", "#9bff9b", "#ffd35a", "#ff8fb1", "#b9a6ff", "#ffffff"],
  };
  // the built-in set: stick figures, balls, toys, reef creatures, monsters, cars and critters (robots and teammates can still be made, but none come built in)
  const DEFAULTS = [
    { kind: "stick", id: "scribble", name: "Scribble", ink: "#1d1a20", headc: "#ffffff", face: "dots", enabled: true },
    { kind: "stick", id: "dash", name: "Dash", ink: "#e95420", headc: "#fff4ec", hat: "cap", hc: "#2f5fd0", extra: "scarf", xc: "#f6c344", face: "big", enabled: true },
    { kind: "stick", id: "lanky", name: "Lanky", ink: "#2f6f6b", headc: "#f3fbf8", hat: "tophat", hc: "#e95420", extra: "tie", xc: "#c8143f", face: "glasses", build: "tall", line: "thin", enabled: true },
    { kind: "stick", id: "pip", name: "Pip", ink: "#6f4bd8", headc: "#f6f2ff", hat: "bow", hc: "#ff6f9f", face: "big", build: "short", enabled: true },
    { kind: "stick", id: "noodle", name: "Noodle", ink: "#1d1a20", headc: "#ffffff", hat: "curl", face: "wink", line: "thin", enabled: true },
    { kind: "stick", id: "inky", name: "Inky", ink: "#1d1a20", headc: "#ffffff", head: "filled", extra: "cape", xc: "#c8143f", line: "bold", enabled: true },
    { kind: "stick", id: "sketch", name: "Sketch", ink: "#3d5a80", headc: "#f2f6fb", hat: "beanie", hc: "#f6c344", extra: "scarf", xc: "#e95420", enabled: true },
    { kind: "stick", id: "twiggy", name: "Twiggy", ink: "#5a3e2b", headc: "#fbf5ee", hat: "spikes", face: "big", extra: "bag", xc: "#c8a165", build: "tall", enabled: true },
    { kind: "stick", id: "doodle", name: "Doodle", ink: "#1d1a20", headc: "#ffffff", hat: "party", hc: "#3ecf8e", face: "big", build: "bighead", enabled: true },
    { kind: "stick", id: "ace", name: "Ace", ink: "#1d1a20", headc: "#ffffff", hat: "spikes", face: "shades", extra: "tie", xc: "#2f5fd0", line: "bold", enabled: true },
    { kind: "stick", id: "king", name: "King", ink: "#7a2e3a", headc: "#fff6f0", hat: "crown", hc: "#c8143f", extra: "cape", xc: "#6f4bd8", enabled: true },
    { kind: "stick", id: "ziggy", name: "Ziggy", ink: "#f4f1ea", headc: "#2c001e", head: "filled", hat: "headband", hc: "#ff3d6e", face: "big", line: "bold", enabled: true },
    { kind: "stick", id: "sprig", name: "Sprig", ink: "#2f7a3a", headc: "#f2fbef", hat: "sprout", face: "dots", build: "bighead", line: "thin", enabled: true },
    { kind: "ball", id: "bounce", name: "Bounce", c1: "#ff5a5a", pattern: "plain", eyes: "big", limbs: "sticks", enabled: true },
    { kind: "ball", id: "marble", name: "Marble", c1: "#6f9bff", c2: "#ffffff", pattern: "swirl", eyes: "big", limbs: "feet", bs: 88, enabled: true },
    { kind: "ball", id: "goal", name: "Goal", c1: "#f7f7f2", c2: "#1d1a20", pattern: "soccer", eyes: "big", hat: "cap", hc: "#e95420", limbs: "sticks", enabled: true },
    { kind: "ball", id: "hoops", name: "Hoops", c1: "#e8782a", c2: "#2a1a14", pattern: "basket", eyes: "sleepy", hat: "headband", hc: "#ffffff", limbs: "sticks", bs: 108, enabled: true },
    { kind: "ball", id: "fuzz", name: "Fuzz", c1: "#d4e94a", c2: "#ffffff", pattern: "tennis", eyes: "big", limbs: "sticks", bs: 90, enabled: true },
    { kind: "ball", id: "splash", name: "Splash", c1: "#ffffff", c2: "#ff5a5a", pattern: "beach", eyes: "big", hat: "bow", hc: "#ff6f9f", limbs: "feet", enabled: true },
    { kind: "ball", id: "sprout", name: "Sprout", c1: "#7ccf6a", c2: "#f6c344", pattern: "spots", eyes: "one", hat: "sprout", limbs: "feet", bs: 95, enabled: true },
    { kind: "toy", id: "bramble", name: "Bramble", type: "teddy", eyes: "button", enabled: true },
    { kind: "toy", id: "brass", name: "Brass", type: "soldier", eyes: "dots", enabled: true },
    { kind: "toy", id: "squeak", name: "Squeak", type: "duck", eyes: "big", enabled: true },
    { kind: "toy", id: "jolly", name: "Jolly", type: "jack", eyes: "big", enabled: true },
    { kind: "toy", id: "tick", name: "Tick", type: "windup", eyes: "dots", enabled: true },
    { kind: "toy", id: "patches", name: "Patches", type: "ragdoll", eyes: "button", enabled: true },
    { kind: "toy", id: "whirl", name: "Whirl", type: "top", eyes: "big", enabled: true },
    { kind: "toy", id: "abby", name: "Abby", type: "block", eyes: "big", enabled: true },
    { kind: "reef", id: "puff", name: "Puff", type: "puffer", eyes: "big", enabled: true },
    { kind: "reef", id: "coral", name: "Coral", type: "seahorse", eyes: "big", enabled: true },
    { kind: "reef", id: "squish", name: "Squish", type: "octopus", eyes: "big", enabled: true },
    { kind: "monster", id: "grumble", name: "Grumble", type: "shaggy", eyes: "dots", enabled: true },
    { kind: "monster", id: "gloop", name: "Gloop", type: "blob", eyes: "big", enabled: true },
    { kind: "monster", id: "nib", name: "Nib", type: "tiny", eyes: "big", enabled: true },
    { kind: "car", id: "zippy", name: "Zippy", type: "roadster", eyes: "big", enabled: true },
    { kind: "car", id: "bumble", name: "Bumble", type: "van", eyes: "big", enabled: true },
    { kind: "car", id: "boulder", name: "Boulder", type: "dumper", eyes: "big", enabled: true },
    { kind: "critter", id: "mossy", name: "Mossy", type: "sloth", eyes: "dots", enabled: true },
    { kind: "critter", id: "bristle", name: "Bristle", type: "boar", eyes: "big", enabled: true },
  ];
  const NAMES = ["Rivet", "Gizmo", "Tinker", "Widget", "Cog", "Ratchet", "Pixel", "Socket", "Dusty", "Tumbler", "Flux", "Ember", "Buzz", "Quark", "Nudge", "Clank"];

  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const pick = (o, k, fallback) => (has(o, k) ? k : fallback);
  const colour = (v, d) => (/^#[0-9a-f]{6}$/i.test(String(v)) ? String(v) : d);
  const num = (v, [min, max, d]) => {
    const n = Number(v);
    return Number.isFinite(n) && v !== "" && v !== null ? Math.round(Math.min(max, Math.max(min, n))) : d;
  };
  /** Make any stored object a safe, complete spec. Older specs (with only "worn") still work. */
  function clean(s) {
    s = s && typeof s === "object" ? s : {};
    if (s.kind === "person") return cleanPerson(s);
    if (s.kind === "image") return cleanImage(s);
    if (s.kind === "stick") return cleanStick(s);
    if (s.kind === "ball") return cleanBall(s);
    if (has(SETS, s.kind)) return cleanToy(s);
    const wear = s.wear === undefined || s.wear === null || s.wear === "" ? (s.worn ? 55 : RANGES.wear[2]) : num(s.wear, RANGES.wear);
    const out = {
      id: String(s.id || "robot").replace(/[^\w.-]/g, "").slice(0, 60) || "robot",
      name: String(s.name || "Robot").slice(0, 40),
      body: pick(PARTS.body, s.body, "box"),
      eyes: pick(PARTS.eyes, s.eyes, "binocular"),
      move: pick(PARTS.move, s.move, "treads"),
      arms: pick(PARTS.arms, s.arms, "claw"),
      acc: pick(PARTS.acc, s.acc, "none"),
      lids: pick(PARTS.lids, s.lids, "none"),
      material: pick(PARTS.material, s.material, "paint"),
      marks: pick(PARTS.marks, s.marks, "none"),
      stencil: String(s.stencil || "").toUpperCase().replace(/[^A-Z0-9 .#·-]/g, "").slice(0, 7),
      rivets: s.rivets !== false,
      c1: colour(s.c1, "#d9a33a"),
      c2: colour(s.c2, "#3a3440"),
      c3: colour(s.c3, "#2f2a33"),
      eye: colour(s.eye, "#7fe7ff"),
      wear,
      worn: wear >= 40,
      enabled: s.enabled !== false,
      archived: s.archived === true,
    };
    for (const k of ["bw", "bh", "hs", "es", "ant", "gloss"]) out[k] = num(s[k], RANGES[k]);
    return out;
  }
  function random(taken) {
    const r = (a) => a[Math.floor(Math.random() * a.length)];
    const keys = (o) => Object.keys(o);
    const between = (a, b) => Math.round(a + Math.random() * (b - a));
    const used = new Set(taken || []);
    const name = NAMES.find((n) => !used.has(n) && Math.random() < 0.5) || r(NAMES);
    return clean({
      id: name.toLowerCase() + "-" + Math.random().toString(36).slice(2, 6),
      name, body: r(keys(PARTS.body)), eyes: r(keys(PARTS.eyes)), move: r(keys(PARTS.move)), arms: r(keys(PARTS.arms)),
      acc: Math.random() < 0.3 ? r(keys(PARTS.acc).slice(1)) : "none",
      lids: Math.random() < 0.4 ? r(keys(PARTS.lids)) : "none",
      material: r(["paint", "paint", "steel", "chrome", "plastic"]),
      marks: Math.random() < 0.35 ? r(keys(PARTS.marks).slice(1)) : "none",
      stencil: Math.random() < 0.3 ? `${name.slice(0, 2).toUpperCase()}-${between(1, 99)}` : "",
      c1: r(PALETTE.c1), c2: r(PALETTE.c2), c3: r(PALETTE.c3), eye: r(PALETTE.eye),
      bw: between(88, 115), bh: between(88, 115), hs: between(90, 118), es: between(85, 125), ant: between(60, 150),
      gloss: between(25, 85), wear: r([between(0, 15), between(20, 50), between(50, 90)]), enabled: true,
    });
  }

  // ---------- drawing helpers ----------
  /** A small seeded random source, so a robot's dirt and scratches are the same everywhere it is drawn. */
  function seeded(text) {
    let h = 2166136261;
    for (const ch of String(text)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    return () => {
      h = Math.imul(h ^ (h >>> 15), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      return ((h ^= h >>> 16) >>> 0) / 4294967296;
    };
  }
  const f1 = (n) => Number(n.toFixed(1));
  let uid = 0;
  let cur = null; // the spec being drawn, for shaded()

  /** A surface: base colour, the material's reflections, form shading, highlight, and grime with wear. */
  function shaded(shape, fill = "c1f") {
    const s = cur;
    const gloss = s ? s.gloss / 100 : 0.55;
    const mat = s ? s.material : "paint";
    const dull = s ? (s.wear / 100) * 0.22 : 0;
    const tint = { steel: ["#b9c0c8", 0.38], chrome: ["#d3d9e0", 0.6], plastic: ["#fff", 0.08] }[mat];
    return `<g class="${fill} edge">${shape}</g>` +
      (tint ? `<g fill="${tint[0]}" opacity="${tint[1]}">${shape}</g>` : "") +
      (mat !== "paint" ? `<g fill="url(#rb-m-${mat})">${shape}</g>` : "") +
      (mat === "steel" ? `<g fill="url(#rb-brush)">${shape}</g>` : "") +
      `<g fill="url(#rb-shade)">${shape}</g>` +
      `<g fill="url(#rb-light)" opacity="${f1(0.25 + gloss * 0.75)}">${shape}</g>` +
      (dull > 0.01 ? `<g fill="#5b4a37" opacity="${f1(dull)}">${shape}</g>` : "");
  }

  // ---------- parts ----------
  // Each body: its outline, the extras drawn on it, and its box (for dirt, marks and rivets).
  const BODY = {
    box: { shape: '<rect x="28" y="50" width="64" height="52" rx="6"/>', box: [28, 50, 92, 102], neck: 50,
      extra: '<rect class="pn" x="36" y="60" width="48" height="34" rx="3"/><path class="vent" d="M42 68h36M42 74h36M42 80h24"/>' +
        '<circle class="c2" cx="76" cy="86" r="4"/><circle class="dk" cx="76" cy="86" r="1.5"/><path class="hl" d="M33 53h54"/>' },
    egg: { shape: '<ellipse cx="60" cy="76" rx="30" ry="28"/>', box: [30, 48, 90, 104], neck: 49,
      extra: '<path class="vent" d="M34 82q26 10 52 0"/><circle class="c2" cx="60" cy="92" r="4.5"/><path class="hl" d="M40 60q8-9 18-10"/>' },
    barrel: { shape: '<rect x="31" y="52" width="58" height="50" rx="8"/>', box: [31, 47, 89, 102], neck: 50,
      extra: '<ellipse class="lid" cx="60" cy="53" rx="29" ry="6"/><rect class="c2" x="31" y="66" width="58" height="5"/><rect class="c2" x="31" y="88" width="58" height="5"/>' },
    // a bin, wider at the top: rim, two ribs and a pressure dial
    hopper: { shape: '<path d="M27 52H93Q97 52 96.4 56L89.4 99Q88.8 102 85.6 102H34.4Q31.2 102 30.6 99L23.6 56Q23 52 27 52Z"/>', box: [24, 52, 96, 102], neck: 52,
      extra: '<rect class="c2" x="21" y="48.5" width="78" height="6.5" rx="2.5"/><path class="vent" d="M37 61l3.5 33M83 61l-3.5 33"/>' +
        '<circle class="pn" cx="60" cy="76" r="9.5"/><path class="vent" d="M53.5 76a6.5 6.5 0 0 1 13 0"/><path class="vent" d="M60 76l4.6-4.6"/><circle class="c2" cx="60" cy="76" r="1.9"/>' +
        '<rect class="dk" x="50" y="90" width="20" height="4" rx="2"/><path class="hl" d="M27 57h66"/>' },
    // floats; a ring circles it
    teardrop: { shape: '<path d="M60 106C44 100 30 88 30 74C30 60 43 50 60 50C77 50 90 60 90 74C90 88 76 100 60 106Z"/>', box: [30, 50, 90, 106], neck: 51,
      extra: '<path class="orb" d="M22 80a38 7 0 0 0 76 0"/><circle class="c2" cx="60" cy="93" r="3"/><path class="hl" d="M41 63q6-9 16-10"/>',
      behind: '<path class="orb back" d="M22 80a38 7 0 0 1 76 0"/>' },
    dome: { shape: '<path d="M26 102V82Q26 50 60 50T94 82V102Z"/>', box: [26, 50, 94, 102], neck: 52,
      extra: '<rect class="c2" x="26" y="86" width="68" height="6"/><circle class="pn" cx="60" cy="71" r="8.5"/><path class="hl" d="M55 67q3-3 7-3"/>' },
  };
  const happy = (pts, w) => pts.map(([x, y]) => `M${x - w} ${y + 2}q${w} -${w + 1} ${w * 2} 0`).join("");
  const flat = (pts, w) => pts.map(([x, y]) => `M${x - w} ${y}h${w * 2}`).join("");
  // Each kind of eyes: the head shell, the eyes themselves (scaled by "es"), where they are, and the beacon stem.
  const EYES = {
    binocular: { beacon: [73, 24, 73, 13], pts: [[47, 34], [73, 34]], r: 7.5, eye: "circle",
      shell: () => '<rect class="dk" x="57" y="40" width="6" height="12" rx="1"/><rect class="dk" x="46" y="36" width="28" height="5" rx="2"/>' +
        shaded('<rect x="35" y="24" width="24" height="20" rx="8"/><rect x="61" y="24" width="24" height="20" rx="8"/>'),
      eyes: (pts) => pts.map(([x, y]) => `<circle class="ring" cx="${x}" cy="${y}" r="7.5"/>`).join("") +
        '<g class="eo"><g class="pu">' + pts.map(([x, y]) => `<circle class="ey" cx="${x}" cy="${y}" r="5"/><circle class="pp" cx="${x}" cy="${y}" r="2.4"/><circle class="gl" cx="${x + 1.8}" cy="${y - 1.8}" r="1.1"/>`).join("") + "</g>@LIDS@</g>" +
        `<path class="eh" d="${happy(pts, 5)}"/><path class="ef" d="${flat(pts, 5)}"/>` },
    visor: { beacon: [60, 20, 60, 10], pts: [[51, 34], [69, 34]], r: 5, eye: "ellipse",
      shell: () => '<rect class="dk" x="54" y="44" width="12" height="8" rx="2"/>' + shaded('<rect x="34" y="20" width="52" height="28" rx="14"/>') +
        '<rect class="vz" x="39" y="27" width="42" height="14" rx="7"/><path class="glass" d="M43 29h26"/>',
      eyes: (pts) => '<g class="eo"><g class="pu">' + pts.map(([x, y]) => `<ellipse class="ey" cx="${x}" cy="${y}" rx="5" ry="4"/>`).join("") + "</g>@LIDS@</g>" +
        `<path class="eh" d="${happy(pts, 5)}"/><path class="ef" d="${flat(pts, 5)}"/>` },
    single: { beacon: [60, 17, 60, 8], pts: [[60, 33]], r: 9.5, eye: "circle",
      shell: () => '<rect class="dk" x="55" y="44" width="10" height="8" rx="2"/>' + shaded('<circle cx="60" cy="32" r="15"/>'),
      eyes: () => '<circle class="ring" cx="60" cy="33" r="9.5"/><g class="eo"><g class="pu"><circle class="ey" cx="60" cy="33" r="6.5"/><circle class="pp" cx="60" cy="33" r="3"/><circle class="gl" cx="62.4" cy="30.6" r="1.4"/></g>@LIDS@</g>' +
        `<path class="eh" d="${happy([[60, 33]], 7)}"/><path class="ef" d="${flat([[60, 33]], 7)}"/>` },
    // three lights in a wide slot
    slot: { beacon: [82, 23, 89, 11], pts: [[46, 33], [60, 33], [74, 33]], r: 3.8, eye: "circle",
      shell: () => '<rect class="dk" x="55" y="43" width="10" height="9" rx="2"/>' + shaded('<rect x="29" y="21" width="62" height="24" rx="12"/>') +
        '<rect class="vz" x="35" y="27" width="50" height="12" rx="6"/><path class="glass" d="M39 29h20"/>',
      eyes: (pts) => '<g class="eo"><g class="pu">' + pts.map(([x, y]) => `<circle class="ey" cx="${x}" cy="${y}" r="3.6"/><circle class="gl" cx="${x + 1.2}" cy="${y - 1.2}" r=".8"/>`).join("") + "</g>@LIDS@</g>" +
        `<path class="eh" d="${happy(pts, 3.4)}"/><path class="ef" d="${flat(pts, 3.4)}"/>` },
    // one big round window with a bolted rim
    porthole: { beacon: [60, 14, 60, 5], pts: [[60, 33]], r: 8, eye: "circle",
      shell: () => '<rect class="dk" x="53" y="49" width="14" height="4" rx="1.5"/>' + shaded('<rect x="36" y="14" width="48" height="38" rx="17"/>') +
        '<circle class="c2" cx="60" cy="33" r="14"/>' +
        [0, 60, 120, 180, 240, 300].map((a) => `<circle class="rv" cx="${(60 + 12 * Math.cos(a * Math.PI / 180)).toFixed(1)}" cy="${(33 + 12 * Math.sin(a * Math.PI / 180)).toFixed(1)}" r="1.1"/>`).join("") +
        '<circle class="vz" cx="60" cy="33" r="10"/><path class="glass" d="M53 28q4-4 9-4"/>',
      eyes: () => '<g class="eo"><g class="pu"><circle class="ey" cx="60" cy="33" r="6"/><circle class="pp" cx="60" cy="33" r="3.2"/><circle class="gl" cx="62.4" cy="30.6" r="1.3"/></g>@LIDS@</g>' +
        `<path class="eh" d="${happy([[60, 33]], 6)}"/><path class="ef" d="${flat([[60, 33]], 6)}"/>` },
    screen: { beacon: [40, 16, 35, 7], pts: [[49.5, 31], [70.5, 31]], r: 5, eye: "rect",
      shell: () => '<rect class="dk" x="55" y="46" width="10" height="6" rx="1"/><rect class="c2" x="28" y="26" width="5" height="12" rx="2"/><rect class="c2" x="87" y="26" width="5" height="12" rx="2"/>' +
        shaded('<rect x="32" y="16" width="56" height="32" rx="6"/>') + '<rect class="vz" x="37" y="21" width="46" height="22" rx="3"/><path class="glass" d="M40 23h22"/>',
      eyes: (pts) => '<g class="eo"><g class="pu">' + pts.map(([x, y]) => `<rect class="ey" x="${x - 3.5}" y="${y - 4.5}" width="7" height="9" rx="1.5"/>`).join("") + "</g>@LIDS@</g>" +
        `<path class="eh" d="${happy(pts, 4.5)}"/><path class="ef" d="${flat(pts, 4.5)}"/><path class="mo" d="M55 39h10"/>` },
  };
  /** Eyelids give the robot an expression; they close with the blink. */
  function lids(kind, e, clipId) {
    if (kind === "none") return "";
    const out = e.pts.map(([x, y], i) => {
      const r = e.r + 1;
      const inner = e.pts.length === 1 ? 1 : x < 60 ? 1 : -1; // which side faces the nose
      if (kind === "sleepy") return `M${x - r} ${y - r}H${x + r}V${f1(y + r * 0.12)}H${x - r}Z`;
      if (kind === "stern") {
        if (e.pts.length === 1) return `M${x - r} ${y - r}H${x + r}V${f1(y - r * 0.35)}L${x} ${f1(y + r * 0.05)}L${x - r} ${f1(y - r * 0.35)}Z`;
        return `M${x - r} ${y - r}H${x + r}V${f1(y - r * (inner > 0 ? -0.05 : 0.6))}L${x - r} ${f1(y - r * (inner > 0 ? 0.6 : -0.05))}Z`;
      }
      return i === e.pts.length - 1 ? `M${x - r} ${y - r}H${x + r}V${f1(y - r * 0.6)}L${x - r} ${f1(y - r * 0.05)}Z` : ""; // curious: one lid tilted
    }).join("");
    return `<path class="lidc" clip-path="url(#${clipId})" d="${out}"/>`;
  }
  function eyeClip(e) {
    return e.pts.map(([x, y]) => e.eye === "circle" ? `<circle cx="${x}" cy="${y}" r="${e.r}"/>` :
      e.eye === "ellipse" ? `<ellipse cx="${x}" cy="${y}" rx="5" ry="4"/>` : `<rect x="${x - 3.5}" y="${y - 4.5}" width="7" height="9" rx="1.5"/>`).join("");
  }
  const MOVE = {
    treads: '<rect class="dk" x="22" y="98" width="76" height="25" rx="12.5"/><rect class="tr" x="26" y="101.5" width="68" height="18" rx="9"/>' +
      '<path class="tl" d="' + Array.from({ length: 10 }, (_, i) => `M${29 + i * 7} 99v3M${29 + i * 7} 119v3`).join("") + '"/>' +
      '<circle class="hub" cx="35" cy="110.5" r="7"/><circle class="hub" cx="85" cy="110.5" r="7"/><circle class="hub" cx="60" cy="110.5" r="5"/>' +
      '<circle class="c2" cx="35" cy="110.5" r="2.5"/><circle class="c2" cx="85" cy="110.5" r="2.5"/><path class="hl soft" d="M32 102h56"/>',
    wheel: '<rect class="dk" x="49" y="96" width="5" height="16" rx="1"/><rect class="dk" x="66" y="96" width="5" height="16" rx="1"/>' +
      '<circle class="dk" cx="60" cy="110" r="13"/><circle class="tyre" cx="60" cy="110" r="11"/><circle class="hub" cx="60" cy="110" r="7"/><circle class="c2" cx="60" cy="110" r="3"/>',
    hover: '<ellipse class="thr" cx="60" cy="111" rx="18" ry="5"/><ellipse class="thr2" cx="60" cy="110" rx="9" ry="2.5"/>',
    legs: '<rect class="dk" x="42" y="96" width="9" height="20" rx="3"/><rect class="dk" x="69" y="96" width="9" height="20" rx="3"/>' +
      '<path class="hl soft" d="M44 99v14M71 99v14"/><ellipse class="c2" cx="46" cy="118" rx="10" ry="5"/><ellipse class="c2" cx="74" cy="118" rx="10" ry="5"/>',
  };
  const ARMS = {
    claw: (l, r) => `<g transform="${l}"><g class="arm armL"><path class="as" d="M32 74L19 83l-2 9"/><circle class="jt" cx="32" cy="74" r="3"/><path class="clw" d="M12 92a5 5 0 0 0 10 0"/></g></g>` +
      `<g transform="${r}"><g class="arm armR"><path class="as" d="M88 74l13 9 2 9"/><circle class="jt" cx="88" cy="74" r="3"/><path class="clw" d="M98 92a5 5 0 0 0 10 0"/></g></g>`,
    stub: (l, r) => `<g transform="${l}"><g class="arm armL"><rect class="c2" x="21" y="68" width="12" height="22" rx="6"/><path class="hl soft" d="M24 72v13"/></g></g>` +
      `<g transform="${r}"><g class="arm armR"><rect class="c2" x="87" y="68" width="12" height="22" rx="6"/><path class="hl soft" d="M90 72v13"/></g></g>`,
    // paddles that float beside the body, not joined to it
    fins: (l, r) => `<g transform="${l}"><g class="arm armL"><path class="c2" d="M25 68q-11 5-10 19q9-1 13-11z"/><path class="hl soft" d="M20 73q-2 4-1 9"/></g></g>` +
      `<g transform="${r}"><g class="arm armR"><path class="c2" d="M95 68q11 5 10 19q-9-1-13-11z"/><path class="hl soft" d="M100 73q2 4 1 9"/></g></g>`,
    none: () => "",
  };

  /** Dirt, scratches and rust for a robot's body, the same every time for the same robot. */
  function weathering(s, b) {
    if (s.wear <= 2) return "";
    const rnd = seeded(s.id + s.body);
    const [x0, y0, x1, y1] = b.box;
    const w = s.wear;
    const at = (a, z) => a + rnd() * (z - a);
    let out = `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" fill="url(#rb-grime)" opacity="${f1(Math.min(1, w / 70))}"/>`;
    for (let i = 0; i < Math.round(w / 9); i++) {
      out += `<ellipse cx="${f1(at(x0, x1))}" cy="${f1(at(y0 + 8, y1))}" rx="${f1(at(3, 9))}" ry="${f1(at(2, 6))}" fill="url(#rb-dirt)" opacity="${f1(0.35 + w / 250)}"/>`;
    }
    for (let i = 0; i < Math.round(w / 11); i++) {
      const x = at(x0 + 3, x1 - 3), y = at(y0 + 4, y1 - 4), dx = at(-7, 7), dy = at(-3, 3);
      out += `<path class="scr" d="M${f1(x)} ${f1(y)}l${f1(dx)} ${f1(dy)}"/><path class="scr2" d="M${f1(x)} ${f1(y + 0.6)}l${f1(dx)} ${f1(dy)}"/>`;
    }
    if (w > 30) {
      for (let i = 0; i < Math.round((w - 30) / 12); i++) {
        const edge = rnd() < 0.5;
        const x = edge ? (rnd() < 0.5 ? at(x0, x0 + 8) : at(x1 - 8, x1)) : at(x0 + 6, x1 - 6);
        const y = edge ? at(y0 + 6, y1 - 6) : at(y1 - 10, y1 - 2);
        const r = at(2, 4.5 + w / 25);
        out += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(r)}" ry="${f1(r * 0.7)}" fill="url(#rb-rust)"/>` +
          `<path class="drip" d="M${f1(x)} ${f1(y + r * 0.6)}v${f1(at(4, 12))}"/>`;
      }
    }
    if (w > 20) {
      // chipped paint along the top edge
      for (let i = 0; i < Math.round(w / 18); i++) out += `<ellipse class="chip" cx="${f1(at(x0 + 4, x1 - 4))}" cy="${f1(y0 + at(1, 4))}" rx="${f1(at(1, 2.6))}" ry="1"/>`;
    }
    return out;
  }
  function markings(s, b) {
    const [x0, y0, x1, y1] = b.box;
    let out = "";
    if (s.marks === "hazard") out += `<rect x="${x0}" y="${y1 - 15}" width="${x1 - x0}" height="8" fill="url(#rb-hazard)" opacity=".92"/>`;
    if (s.marks === "stripe") out += `<rect x="55" y="${y0}" width="10" height="${y1 - y0}" class="c2" opacity=".9"/>`;
    if (s.marks === "band") out += `<rect x="${x0}" y="${f1((y0 + y1) / 2 + 2)}" width="${x1 - x0}" height="7" class="c2" opacity=".95"/>`;
    if (s.stencil) {
      const y = s.body === "box" ? 91 : y1 - 7;
      out += `<text class="stencil" x="60" y="${y}" text-anchor="middle">${s.stencil.replace(/[<>&]/g, "")}</text>`;
    }
    return out;
  }
  function rivets(s, b) {
    if (!s.rivets) return "";
    const [x0, y0, x1, y1] = b.box;
    const pts = s.body === "egg" ? [[40, 66], [80, 66], [36, 84], [84, 84]]
      : s.body === "teardrop" ? [[40, 70], [80, 70]]
      : s.body === "hopper" ? [[29, 60], [91, 60], [33.5, 96], [86.5, 96]]
      : [[x0 + 4, y0 + 6], [x1 - 4, y0 + 6], [x0 + 4, y1 - 5], [x1 - 4, y1 - 5]];
    return pts.map(([x, y]) => `<circle class="rv" cx="${x}" cy="${y}" r="1.6"/><circle class="rvh" cx="${x - 0.5}" cy="${y - 0.5}" r=".6"/>`).join("");
  }

  // Accessories sit on the head; HEAD_TOP is where the head starts for each kind of eyes.
  const HEAD_TOP = { binocular: 24, visor: 20, single: 17, screen: 16, slot: 21, porthole: 14 };
  const ACC = {
    none: () => "",
    hardhat: (t) => `<g class="acc"><path class="hat" d="M38 ${t + 1}q0-15 22-15t22 15z"/><rect class="hat" x="33" y="${t - 1}" width="54" height="5" rx="2.5"/><path class="hatl" d="M60 ${t - 14}v12M51 ${t - 11}l2 9M69 ${t - 11}l-2 9"/><path class="hl soft" d="M44 ${t - 6}q6-7 14-8"/></g>`,
    reel: (t) => `<g class="acc"><circle class="reel" cx="84" cy="${t - 6}" r="11"/>` +
      [0, 72, 144, 216, 288].map((a) => `<circle class="reelh" cx="${(84 + 6 * Math.cos(a * Math.PI / 180)).toFixed(1)}" cy="${(t - 6 + 6 * Math.sin(a * Math.PI / 180)).toFixed(1)}" r="2.2"/>`).join("") +
      `<circle class="reelh" cx="84" cy="${t - 6}" r="1.8"/><path class="film" d="M74 ${t}q-10 6-20 2"/></g>`,
    cap: (t) => `<g class="acc"><path class="capc" d="M42 ${t + 1}q0-14 18-14t18 14z"/><path class="capc" d="M76 ${t - 1}h16q2 0 1 2.5l-1 1.5h-16z"/><circle class="c2" cx="60" cy="${t - 13}" r="2.2"/></g>`,
    phones: (t) => `<g class="acc"><path class="band" d="M33 ${t + 12}q0-20 27-20t27 20"/><rect class="cup" x="27" y="${t + 8}" width="9" height="16" rx="4"/><rect class="cup" x="84" y="${t + 8}" width="9" height="16" rx="4"/></g>`,
    bow: (t) => `<g class="acc"><path class="bow" d="M60 ${t - 3}l-12-7v14zM60 ${t - 3}l12-7v14z"/><circle class="bow" cx="60" cy="${t - 3}" r="3.2"/></g>`,
    flower: (t) => `<g class="acc"><path class="stemf" d="M46 ${t + 1}q-2-8 2-13"/>` +
      [0, 72, 144, 216, 288].map((a) => `<circle class="petal" cx="${(48 + 5 * Math.cos(a * Math.PI / 180)).toFixed(1)}" cy="${(t - 14 + 5 * Math.sin(a * Math.PI / 180)).toFixed(1)}" r="3.6"/>`).join("") +
      `<circle class="pistil" cx="48" cy="${t - 14}" r="2.6"/></g>`,
  };
  const ZZZ = '<g class="zzz"><text x="88" y="22">z</text><text x="96" y="12">z</text><text x="105" y="2">Z</text></g>';
  const BROOM = '<g class="broom"><path class="bstick" d="M104 46L86 110"/><path class="bhead" d="M79 106l16 4-4 16-17-5z"/><path class="bline" d="M80 112l14 4M78 118l14 4"/></g>';
  const CONFETTI = '<g class="confetti">' + [[30, "#ff3d6e"], [48, "#f6c344"], [66, "#3ecf8e"], [84, "#6f9bff"], [40, "#b28cff"], [76, "#ff9f43"]]
    .map(([x, c], i) => `<rect x="${x}" y="${-6 - (i % 3) * 7}" width="5" height="8" rx="1" fill="${c}" style="--i:${i}"/>`).join("") + "</g>";
  const GEAR = '<g transform="translate(-4 -16) scale(.85)"><g class="gear"><path d="M104 34h6l1 4 4 2 3-3 4 4-3 3 2 4 4 1v6l-4 1-2 4 3 3-4 4-3-3-4 2-1 4h-6l-1-4-4-2-3 3-4-4 3-3-2-4-4-1v-6l4-1 2-4-3-3 4-4 3 3 4-2z"/><circle cx="107" cy="51" r="4.5"/></g></g>';
  const STEAM = '<g class="steam"><circle cx="93" cy="24" r="4.5"/><circle cx="100" cy="15" r="6"/><circle cx="108" cy="5" r="7.5"/></g>';


  // ---------- people: teammates who own sessions ----------
  // A person is a spec with kind "person". The same state classes drive them: they type on a
  // laptop while working, raise a hand when they need you, think with a hand on the chin.
  // Teammates can be animals: the same body, clothes, glasses and poses, with an animal's head and paws.
  // fur = "skin", markings = "hairc", light fur (muzzle, inner ears) = "fur2"
  const ANIMALS = {
    bear: { name: "Bear", skin: "#8a5a3b", hairc: "#4a2e1e", fur2: "#d9b48f", eye: "#1e1410" },
    panda: { name: "Panda", skin: "#f4f1ea", hairc: "#1f1d1f", fur2: "#ffffff", eye: "#1a1a1a" },
    cat: { name: "Cat", skin: "#e39a4f", hairc: "#b0602a", fur2: "#fbe8d2", eye: "#4f8a3a" },
    fox: { name: "Fox", skin: "#e0702a", hairc: "#2a1a16", fur2: "#fbf3ea", eye: "#3a2210" },
    dog: { name: "Dog", skin: "#d8b07a", hairc: "#7a4a2a", fur2: "#f7ead6", eye: "#2b1a12" },
    rabbit: { name: "Rabbit", skin: "#d9d4ce", hairc: "#8f8883", fur2: "#f8e1e4", eye: "#2b1a12" },
    lion: { name: "Lion", skin: "#e2b45f", hairc: "#9a5a22", fur2: "#f8e6c2", eye: "#4a2e10" },
    raccoon: { name: "Raccoon", skin: "#9a958f", hairc: "#2e2b2a", fur2: "#f1eee9", eye: "#1a1a1a" },
    koala: { name: "Koala", skin: "#a7a8ab", hairc: "#2e2b2e", fur2: "#eceae6", eye: "#1a1a1a" },
    tiger: { name: "Tiger", skin: "#ef8a2c", hairc: "#2a1a14", fur2: "#fbf2e6", eye: "#5a8a2a" },
    monkey: { name: "Monkey", skin: "#7a4f33", hairc: "#4a2e1e", fur2: "#e9c7a0", eye: "#2b1a12" },
    // sea creatures: no feet, they float with bubbles; flippers, fins or tentacles for arms
    dolphin: { name: "Dolphin", sea: true, skin: "#7fa7c9", hairc: "#4f7598", fur2: "#e8f1f7", eye: "#1a1a2a" },
    fish: { name: "Fish", sea: true, skin: "#ff8a2a", hairc: "#fbfbf6", fur2: "#ffc777", eye: "#1a1a1a" },
    shark: { name: "Shark", sea: true, skin: "#8796a5", hairc: "#5d6c7b", fur2: "#f1f3f5", eye: "#1a1a1a" },
    whale: { name: "Whale", sea: true, skin: "#4a6b9c", hairc: "#2c446b", fur2: "#dbe5f0", eye: "#1a1a1a" },
    octopus: { name: "Octopus", sea: true, skin: "#e86a8a", hairc: "#c24d6e", fur2: "#f7c1cf", eye: "#1a1a1a" },
    turtle: { name: "Turtle", sea: true, skin: "#8dbf6a", hairc: "#4f7a3a", fur2: "#e9dca4", eye: "#1a1a1a" },
    crab: { name: "Crab", sea: true, skin: "#e5533b", hairc: "#b53a26", fur2: "#f6c3a3", eye: "#1a1a1a" },
  };
  const isSea = (sp) => !!(ANIMALS[sp] && ANIMALS[sp].sea);
  const PERSON = {
    species: Object.fromEntries(Object.entries(ANIMALS).map(([k, v]) => [k, v.name])),
    face: { oval: "Oval", round: "Round", long: "Long", square: "Square jaw" },
    hair: { short: "Short", wavy: "Short and wavy", curly: "Curly top, faded sides", buzz: "Buzz cut", side: "Side part", long: "Long", bun: "Bun", ponytail: "Ponytail", hijab: "Hijab", bald: "Bald" },
    beard: { none: "Clean shaven", stubble: "Stubble", short: "Short beard", full: "Full beard", goatee: "Goatee", moustache: "Moustache" },
    brows: { thin: "Thin", medium: "Medium", thick: "Thick" },
    glasses: { none: "No glasses", round: "Round glasses", square: "Square glasses" },
    smile: { grin: "Big grin", smile: "Smile", calm: "Calm" },
    top: { twotone: "Two-tone sweater", hoodie: "Hoodie", sweater: "Sweater", tshirt: "T-shirt", shirt: "Collared shirt", jacket: "Open jacket", puffer: "Puffer jacket" },
    layer: { tee: "T-shirt under it", hoodie: "Hoodie under it" },
    print: { none: "Plain", chest: "Chest print", label: "Small label", band: "Wide stripe" },
    acc: { none: "Nothing on", phones: "Headphones", cap: "Cap", beanie: "Beanie" },
  };
  const P_RANGES = { hs: [85, 115, 100] };
  const SKINS = ["#f3d2b8", "#e8b996", "#d4a07a", "#c68f6a", "#b07a56", "#8d5a3c", "#6b4229", "#4a2c1c"];
  const P_PALETTE = {
    hairc: ["#1c1412", "#2b1b16", "#4a2f25", "#7a4a2a", "#b07a3c", "#d8b46a", "#9a9490", "#e8e4dc"],
    c1: ["#1f1d1f", "#4a4d4c", "#3d5a80", "#7a2e3a", "#2f6f6b", "#c8a165", "#e8e4dc", "#6b5b95"],
    c2: ["#ece6d6", "#f2f2f0", "#e95420", "#f2c14e", "#9fd8ff", "#1f1d1f"],
  };
  function cleanPerson(s) {
    const out = {
      kind: "person",
      id: String(s.id || "person").replace(/[^\w.-]/g, "").slice(0, 60) || "person",
      name: String(s.name || "Teammate").slice(0, 40),
      enabled: s.enabled !== false,
      archived: s.archived === true,
    };
    for (const k of Object.keys(PERSON)) out[k] = pick(PERSON[k], s[k], Object.keys(PERSON[k])[0]);
    out.species = pick(PERSON.species, s.species, "bear");
    out.face = pick(PERSON.face, s.face, "oval");
    out.hair = pick(PERSON.hair, s.hair, "short");
    out.beard = pick(PERSON.beard, s.beard, "none");
    out.brows = pick(PERSON.brows, s.brows, "medium");
    out.smile = pick(PERSON.smile, s.smile, "smile");
    out.top = pick(PERSON.top, s.top, "sweater");
    out.skin = colour(s.skin, "#c68f6a");
    out.hairc = colour(s.hairc, "#2b1b16");
    out.hair2 = colour(s.hair2, out.hairc);
    out.eye = colour(s.eye, "#2b1a12");
    out.c1 = colour(s.c1, "#3d5a80");
    out.c2 = colour(s.c2, "#e8e4dc");
    out.c3 = colour(s.c3, "#4a3326");
    out.pc = colour(s.pc, "#f2f2f0");
    out.fur2 = colour(s.fur2, (ANIMALS[out.species] || {}).fur2 || "#f3e6d4");
    out.hs = num(s.hs, P_RANGES.hs);
    return out;
  }

  // head shape per animal: half width, half height, how wide the jaw stays (as in FACE)
  const HEADS = { bear: [23, 22, 0.85], panda: [23.5, 22, 0.85], cat: [23, 21, 0.72], fox: [24, 21, 0.3], dog: [22, 23, 0.7], rabbit: [21, 22, 0.75],
    lion: [22, 22, 0.78], raccoon: [23, 21, 0.5], koala: [23, 22, 0.85], tiger: [23.5, 22, 0.78], monkey: [21, 22, 0.7],
    dolphin: [22, 21, 0.6], fish: [22, 21, 0.75], shark: [23, 21, 0.45], whale: [25, 21, 0.9], octopus: [25, 25, 0.8], turtle: [20, 20, 0.7], crab: [24, 18, 0.95] };
  // an animal's body: round, furry, with a lighter belly, feet and (for some) a tail behind it
  const A_BODY = "M31 128Q27 99 40 84Q49 75 60 75Q71 75 80 84Q93 99 89 128Z";
  const tailLine = (d, w, rings) => `<path class="tlo" stroke-width="${w + 1.6}" d="${d}"/><path class="tl" stroke-width="${w}" d="${d}"/>` + (rings ? `<path class="tls" stroke-width="${w}" stroke-dasharray="${rings}" d="${d}"/>` : "");
  const TAILS = {
    cat: tailLine("M86 120Q104 122 104 104Q104 92 110 88", 6),
    tiger: tailLine("M86 120Q104 122 104 104Q104 92 110 88", 6.5, "2.5 5"),
    monkey: tailLine("M86 118Q108 124 108 100Q108 84 98 84Q92 86 96 92", 4.5),
    lion: tailLine("M86 120Q106 124 104 102", 3.5) + '<circle class="mk ol" cx="104" cy="100" r="4.8"/>',
    dog: tailLine("M86 116Q98 113 100 98", 5),
    raccoon: tailLine("M86 120Q106 122 106 100Q106 90 112 84", 9, "4 4"),
    fox: '<path class="fu ol" d="M84 122Q113 127 113 98Q111 84 100 79Q107 96 97 108Q91 114 84 114Z"/><path class="mz" d="M113 98Q111 84 100 79Q105 89 104 96Q109 95 113 98Z"/>',
  };
  // the outline each body is clipped to (belly, scales and stripes stay inside it)
  const SEA_BODY = { whale: A_BODY, fish: A_BODY, turtle: "M28 124Q26 90 60 80Q94 90 92 124Q60 130 28 124Z", crab: "M30 104Q30 84 60 84Q90 84 90 104Q90 124 60 124Q30 124 30 104Z", octopus: "M40 96Q40 80 60 80Q80 80 80 96Q80 104 60 104Q40 104 40 96Z" };
  const bodyPath = (sp) => (isSea(sp) ? SEA_BODY[sp] || "M34 128Q30 100 41 85Q50 76 60 76Q70 76 79 85Q90 100 86 128Z" : A_BODY);
  const FLUKE = '<path class="fu ol" d="M82 116Q98 118 103 106Q109 113 117 110Q112 118 106 121Q111 126 116 130Q104 130 98 125Q91 128 82 125Z"/>';
  const BUBBLES = '<g class="bubs"><circle cx="99" cy="70" r="2.4"/><circle cx="105" cy="56" r="1.6"/><circle cx="96" cy="44" r="3"/><circle cx="18" cy="84" r="1.8"/><circle cx="22" cy="66" r="2.6"/></g>';
  function seaBody(s, id) {
    const sp = s.species, body = bodyPath(sp);
    const clip = (inner) => `<g clip-path="url(#${id}t)">${inner}<path d="${body}" fill="url(#rb-shade)" opacity=".55"/></g>`;
    const neck = '<path class="sk" d="M50 60V88H70V60Z"/>';
    const torso = (inner) => (sp === "octopus" ? "" : neck) + `<path class="fu ol" d="${body}"/>` + clip(inner);
    switch (sp) {
      case "dolphin": case "shark":
        return `<g class="tail">${FLUKE}</g>` + torso(`<ellipse class="mz" cx="60" cy="114" rx="19" ry="22"/>` +
          (sp === "shark" ? '<path class="mks" d="M37 92q3 4 0 8M41 91q3 4 0 8M83 92q-3 4 0 8M79 91q-3 4 0 8"/>' : ""));
      case "whale":
        return `<g class="tail">${FLUKE}</g>` + torso(`<path class="mz" d="M30 100Q60 92 90 100V130H30Z"/><path class="grv" d="M44 104v24M52 102v26M60 101v27M68 102v26M76 104v24"/>`);
      case "fish": {
        let scales = "";
        for (let r = 0; r < 5; r++) for (let c = 0; c < 7; c++) scales += `<path class="scl" d="M${24 + c * 11 + (r % 2) * 5.5} ${88 + r * 8}q5.5 6 11 0"/>`;
        return `<g class="tail"><path class="fu ol" d="M84 112L112 94Q104 113 112 130L84 122Z"/><path class="mk" d="M96 104L104 99Q101 113 104 125L96 118Z"/></g>` +
          torso(scales + '<path class="mk" d="M20 94H100V102H20Z"/><path class="mkl" d="M20 94H100M20 102H100"/><ellipse class="mz" cx="60" cy="118" rx="16" ry="12"/>') +
          '<path class="fu ol" d="M52 124L60 130L68 124Z"/>';
      }
      case "octopus": {
        const arms = [[46, "M46 100Q36 112 40 122Q44 130 34 128"], [53, "M53 102Q48 116 54 124Q58 130 50 130"], [60, "M60 103Q60 116 64 122Q68 128 62 130"],
          [67, "M67 102Q74 114 68 122Q64 128 72 130"], [74, "M74 100Q86 110 80 120Q76 128 86 128"]];
        return `<g class="tail">${arms.map(([, d]) => tailLine(d, 7)).join("")}${arms.map(([x]) => `<circle class="mz" cx="${x + (x < 60 ? -3 : x > 60 ? 3 : 2)}" cy="114" r="1.3"/>`).join("")}</g>` +
          `<path class="sk" d="M48 62V90H72V62Z"/>` + torso("");
      }
      case "turtle":
        return `<g class="tail"></g>` + `<ellipse class="fu ol" cx="38" cy="125" rx="11" ry="4.5" transform="rotate(-12 38 125)"/><ellipse class="fu ol" cx="82" cy="125" rx="11" ry="4.5" transform="rotate(12 82 125)"/>` +
          neck + `<path class="mk ol" d="${body}"/>` + clip(`<path class="mz" d="M38 126Q36 96 60 90Q84 96 82 126Z"/><path class="pls" d="M41 104H79M39 115H81M60 90V128"/>`) +
          '<path class="shl" d="M28 124Q26 90 60 80Q94 90 92 124"/>';
      case "crab":
        return `<g class="tail">${[-1, 1].map((d) => [0, 1, 2].map((k) => `<path class="leg" d="M${60 + d * 26} ${100 + k * 7}l${d * 12} ${-4 + k * 4}l${d * 4} ${8 + k * 2}"/>`).join("")).join("")}</g>` +
          torso(`<ellipse class="mz" cx="60" cy="114" rx="20" ry="9"/><path class="mks" d="M50 92q10 4 20 0"/>`);
      default:
        return torso("");
    }
  }
  function animalBody(s, id) {
    if (isSea(s.species)) return seaBody(s, id) + BUBBLES;
    const feet = s.species === "panda" ? "mk" : "fu";
    return `<g class="tail">${TAILS[s.species] || ""}</g>` +
      `<path class="sk" d="M50 62V86H70V62Z"/>` +
      `<path class="fu ol" d="${A_BODY}"/><g clip-path="url(#${id}t)">` +
      (s.species === "panda" ? '<path class="mk" d="M20 74H100V95Q60 102 20 95Z"/>' : "") +
      `<ellipse class="mz" cx="60" cy="112" rx="17" ry="19"/><path d="${A_BODY}" fill="url(#rb-shade)" opacity=".6"/></g>` +
      [45, 75].map((x) => `<ellipse class="${feet} ol" cx="${x}" cy="125.5" rx="9.5" ry="4.6"/><path class="toe" d="M${x - 3} 123.5v2.6M${x + 1} 123.3v2.8"/>`).join("");
  }
  /** An animal head's parts: behind the head, ears, markings on the face (clipped to it), muzzle and nose. */
  const sp2 = (s) => s.species;
  function animalParts(s, W, H, cx, cy) {
    const t = cy - H, L = cx - W, R = cx + W;
    const both = (fn) => fn(-1) + fn(1); // draw a part on the left (-1) and the right (1)
    const nose = `<path class="nz" d="M${cx - 3.6} ${cy + 4.4}Q${cx} ${cy + 3.2} ${cx + 3.6} ${cy + 4.4}Q${cx + 1.2} ${cy + 8.4} ${cx} ${cy + 8.4}Q${cx - 1.2} ${cy + 8.4} ${cx - 3.6} ${cy + 4.4}Z"/><path class="phl" d="M${cx} ${cy + 8.4}v2.6"/>`;
    const pads = both((d) => `<circle class="mz" cx="${cx + d * 3.6}" cy="${cy + 9.5}" r="4.4"/>`);
    const snout = `<ellipse class="mz" cx="${cx}" cy="${cy + 9.5}" rx="10" ry="7.5"/>`;
    const whisk = both((d) => `<path class="wsk" d="M${cx + d * 8} ${cy + 8}l${d * 9} -2.5M${cx + d * 8} ${cy + 10}l${d * 9.5} .5"/>`);
    const roundEars = (r, cls, inner) => both((d) => `<circle class="${cls} ol" cx="${f1(cx + d * W * 0.74)}" cy="${f1(t + 3)}" r="${r}"/>` +
      (inner ? `<circle class="mz" cx="${f1(cx + d * W * 0.74)}" cy="${f1(t + 3.5)}" r="${f1(r * 0.52)}"/>` : ""));
    const pointEars = (tipY, spread, tip) => both((d) => {
      const base1 = cx + d * W, base2 = cx + d * 5, tx = cx + d * W * spread;
      const ear = `M${f1(base1 + d * 1)} ${cy - 6}L${f1(tx)} ${f1(tipY)}L${f1(base2)} ${f1(t + 2)}Z`;
      const inner = `M${f1(base1 - d * 3.5)} ${cy - 8}L${f1(tx - d * 1.2)} ${f1(tipY + 6)}L${f1(base2 + d * 3.5)} ${f1(t + 4)}Z`;
      const tipD = `M${f1(tx)} ${f1(tipY)}L${f1(tx + (base1 - tx) * 0.33)} ${f1(tipY + (cy - 6 - tipY) * 0.33)}L${f1(tx + (base2 - tx) * 0.33)} ${f1(tipY + (t + 2 - tipY) * 0.33)}Z`;
      return `<path class="fu ol" d="${ear}"/><path class="mz" d="${inner}"/>` + (tip ? `<path class="mk" d="${tipD}"/>` : "");
    });
    const p = { back: "", ears: "", marks: "", muzzle: snout, nose, my: cy + 12.5, whites: false };
    switch (s.species) {
      case "bear":
        p.ears = roundEars(7.5, "fu", true);
        break;
      case "panda":
        p.ears = roundEars(7.8, "mk", false);
        p.marks = both((d) => `<ellipse class="mk" cx="${cx + d * 8.5}" cy="${cy + 1.5}" rx="5.6" ry="7" transform="rotate(${d * -28} ${cx + d * 8.5} ${cy + 1.5})"/>`);
        p.muzzle = `<ellipse class="mz" cx="${cx}" cy="${cy + 10}" rx="8.5" ry="6"/>`;
        p.whites = true;
        break;
      case "cat":
        p.ears = pointEars(t - 10, 0.75, false);
        p.marks = `<path class="mks" d="M${cx} ${f1(t + 1)}v6M${cx - 6} ${f1(t + 2)}l1.2 5M${cx + 6} ${f1(t + 2)}l-1.2 5"/>`;
        p.muzzle = pads + whisk;
        p.nose = `<path class="nzp" d="M${cx - 2.6} ${cy + 5}H${cx + 2.6}L${cx} ${cy + 7.6}Z"/><path class="phl" d="M${cx} ${cy + 7.6}v2.4"/>`;
        break;
      case "fox":
        p.ears = pointEars(t - 14, 0.82, true);
        p.marks = `<path class="mz" d="M${f1(L - 2)} ${cy + 1}Q${cx - 8} ${cy + 1} ${cx} ${cy + 6}Q${cx + 8} ${cy + 1} ${f1(R + 2)} ${cy + 1}V130H${f1(L - 2)}Z"/>`;
        p.muzzle = whisk;
        break;
      case "dog":
        p.marks = `<ellipse class="mk" opacity=".55" cx="${cx + 9}" cy="${cy - 1}" rx="7" ry="6.5"/>`;
        p.ears = "";
        p.over = both((d) => `<path class="mk ol" d="M${f1(cx + d * (W - 4))} ${f1(t + 2)}Q${f1(cx + d * (W + 11))} ${f1(t + 2)} ${f1(cx + d * (W + 7))} ${cy + 10}Q${f1(cx + d * (W + 3))} ${cy + 14} ${f1(cx + d * (W - 1))} ${cy + 4}Z"/>`);
        p.nose = `<ellipse class="nz" cx="${cx}" cy="${cy + 6}" rx="4.3" ry="3"/><circle class="gl" cx="${cx - 1.3}" cy="${cy + 5}" r=".9"/><path class="phl" d="M${cx} ${cy + 9}v2"/>`;
        break;
      case "rabbit":
        p.ears = both((d) => `<g transform="rotate(${d * 10} ${cx + d * 8} ${f1(t - 10)})"><ellipse class="fu ol" cx="${cx + d * 8}" cy="${f1(t - 10)}" rx="5.6" ry="15"/><ellipse class="mz" cx="${cx + d * 8}" cy="${f1(t - 9)}" rx="2.8" ry="11"/></g>`);
        p.muzzle = pads + whisk;
        p.nose = `<ellipse class="nzp" cx="${cx}" cy="${cy + 5.6}" rx="2.4" ry="1.8"/><path class="phl" d="M${cx} ${cy + 7.2}v2.6"/>`;
        break;
      case "lion": {
        let mane = "";
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2;
          mane += `<circle class="mk" cx="${f1(cx + (W + 5) * Math.cos(a))}" cy="${f1(cy + 2 + (H + 5) * Math.sin(a))}" r="8"/>`;
        }
        p.back = `<g class="ol">${mane}</g>${mane}`;
        p.ears = roundEars(5, "fu", true);
        p.muzzle = pads + whisk;
        break;
      }
      case "raccoon":
        p.ears = pointEars(t - 6, 0.7, true);
        p.marks = `<path class="mz" d="M${f1(L)} ${cy - 5}Q${cx} ${cy - 13} ${f1(R)} ${cy - 5}V${cy - 3}H${f1(L)}Z"/>` +
          `<path class="mk" d="M${f1(L - 2)} ${cy - 3}Q${cx} ${cy - 6} ${f1(R + 2)} ${cy - 3}L${f1(R + 2)} ${cy + 5}Q${cx + 9} ${cy + 9} ${cx + 3} ${cy + 3}Q${cx} ${cy + 1} ${cx - 3} ${cy + 3}Q${cx - 9} ${cy + 9} ${f1(L - 2)} ${cy + 5}Z"/>` +
          `<ellipse class="mz" cx="${cx}" cy="${cy + 13}" rx="13" ry="9"/>`;
        p.muzzle = whisk;
        p.whites = true;
        break;
      case "koala":
        p.ears = both((d) => `<circle class="fu ol" cx="${f1(cx + d * W * 0.98)}" cy="${f1(t + 8)}" r="10.5"/><circle class="mz" cx="${f1(cx + d * W * 0.98)}" cy="${f1(t + 8.5)}" r="6.2"/>`);
        p.muzzle = "";
        p.nose = `<ellipse class="nz" cx="${cx}" cy="${cy + 7}" rx="4.8" ry="6.2"/><ellipse class="gl" opacity=".5" cx="${cx - 1.6}" cy="${cy + 4.6}" rx="1.2" ry="2"/>`;
        p.my = cy + 16;
        break;
      case "tiger":
        p.ears = roundEars(6.5, "fu", true);
        p.marks = `<path class="mk" d="M${cx} ${f1(t - 1)}l-2.4 8 2.4 3 2.4-3ZM${cx - 8} ${f1(t + 1)}l1 7 2-6ZM${cx + 8} ${f1(t + 1)}l-1 7-2-6Z` +
          [-1, 1].map((d) => `M${f1(cx + d * (W + 1))} ${cy + 2}l${d * -9} 1.6 ${d * 9} 1.8ZM${f1(cx + d * (W + 1))} ${cy + 8}l${d * -7.5} .4 ${d * 7.5} 2Z`).join("") + `"/>`;
        p.muzzle = pads + whisk;
        p.nose = `<path class="nzp" d="M${cx - 3} ${cy + 5}H${cx + 3}L${cx} ${cy + 8}Z"/><path class="phl" d="M${cx} ${cy + 8}v2.2"/>`;
        break;
      case "dolphin":
      case "shark": {
        const big = sp2(s) === "shark";
        p.back = `<path class="fu ol" d="M${cx - 3} ${f1(t + 4)}Q${cx + 3} ${f1(t - (big ? 17 : 11))} ${cx + (big ? 15 : 12)} ${f1(t - (big ? 16 : 10))}Q${cx + 7} ${f1(t - 3)} ${cx + 9} ${f1(t + 4)}Z"/>`;
        p.marks = `<path class="mz" d="M${f1(L - 2)} ${cy + 7}Q${cx} ${cy + 2} ${f1(R + 2)} ${cy + 7}V130H${f1(L - 2)}Z"/>` +
          (big ? `<path class="mks" d="M${f1(L + 2)} ${cy + 1}q2 3 0 6M${f1(L + 5)} ${cy}q2 3 0 6M${f1(R - 2)} ${cy + 1}q-2 3 0 6M${f1(R - 5)} ${cy}q-2 3 0 6"/>` : "") +
          `<ellipse class="mk" cx="${cx}" cy="${f1(t + 3.5)}" rx="2.2" ry="1.1"/>`;
        p.muzzle = big ? "" : `<ellipse class="fu ol" cx="${cx}" cy="${cy + 11}" rx="8.5" ry="5.5"/><path class="mz" d="M${cx - 8.4} ${cy + 11.5}Q${cx} ${cy + 18} ${cx + 8.4} ${cy + 11.5}Z"/>`;
        p.nose = big ? `<circle class="nz" cx="${cx - 3}" cy="${cy + 5}" r=".9"/><circle class="nz" cx="${cx + 3}" cy="${cy + 5}" r=".9"/>` : "";
        p.my = big ? cy + 12 : cy + 11.5;
        break;
      }
      case "whale":
        p.back = `<g class="spout"><path d="M${cx} ${f1(t + 2)}q-1-8-7-11M${cx} ${f1(t + 2)}q1-8 7-11M${cx} ${f1(t + 2)}v-12"/><circle cx="${cx - 8}" cy="${f1(t - 10)}" r="2"/><circle cx="${cx + 8}" cy="${f1(t - 10)}" r="2"/><circle cx="${cx}" cy="${f1(t - 13)}" r="2"/></g>`;
        p.marks = `<path class="mz" d="M${f1(L - 2)} ${cy + 8}Q${cx} ${cy + 4} ${f1(R + 2)} ${cy + 8}V130H${f1(L - 2)}Z"/><path class="grv" d="M${cx - 12} ${cy + 10}v12M${cx - 6} ${cy + 9}v13M${cx} ${cy + 9}v13M${cx + 6} ${cy + 9}v13M${cx + 12} ${cy + 10}v12"/>`;
        p.muzzle = ""; p.nose = `<ellipse class="mk" cx="${cx}" cy="${f1(t + 3)}" rx="2.4" ry="1.1"/>`;
        break;
      case "fish":
        p.back = `<path class="fu ol" d="M${cx - 12} ${f1(t + 5)}L${cx - 9} ${f1(t - 7)}L${cx - 4} ${f1(t - 1)}L${cx} ${f1(t - 10)}L${cx + 4} ${f1(t - 1)}L${cx + 9} ${f1(t - 7)}L${cx + 12} ${f1(t + 5)}Z"/>`;
        p.ears = both((d) => `<path class="mk ol" d="M${f1(cx + d * (W - 1))} ${cy - 2}Q${f1(cx + d * (W + 11))} ${cy - 10} ${f1(cx + d * (W + 9))} ${cy + 8}Z"/>`);
        p.marks = `<path class="mk" d="M${f1(L - 2)} ${cy - 16}Q${f1(L + 7)} ${cy} ${f1(L - 2)} ${cy + 16}ZM${f1(R + 2)} ${cy - 16}Q${f1(R - 7)} ${cy} ${f1(R + 2)} ${cy + 16}Z"/>`;
        p.muzzle = ""; p.nose = "";
        break;
      case "octopus":
        p.marks = [[-12, -14, 2.6], [8, -18, 3.2], [15, -8, 2], [-17, -4, 1.8], [-3, -20, 1.6]].map(([x, y, r]) => `<circle class="mk" cx="${cx + x}" cy="${cy + y}" r="${r}"/>`).join("");
        p.muzzle = ""; p.nose = "";
        break;
      case "turtle":
        p.marks = `<path class="mk" opacity=".35" d="M${cx - 8} ${f1(t + 3)}l4 4 4-4 4 4 4-4v-3h-16Z"/>`;
        p.muzzle = ""; p.nose = `<circle class="nz" cx="${cx - 2}" cy="${cy + 6}" r=".9"/><circle class="nz" cx="${cx + 2}" cy="${cy + 6}" r=".9"/>`;
        break;
      case "crab":
        p.back = both((d) => `<path class="stk" d="M${cx + d * 9} ${f1(t + 4)}L${cx + d * 12} ${f1(t - 9)}"/><path class="stk2" d="M${cx + d * 4} ${f1(t + 2)}q${d * 6} -14 ${d * 18} -16"/>`);
        p.muzzle = ""; p.nose = "";
        p.marks = `<path class="mz" d="M${f1(L - 2)} ${cy + 9}Q${cx} ${cy + 6} ${f1(R + 2)} ${cy + 9}V130H${f1(L - 2)}Z"/>`;
        break;
      case "monkey":
        p.ears = both((d) => `<circle class="fu ol" cx="${f1(cx + d * (W + 2))}" cy="${cy + 1}" r="8"/><circle class="mz" cx="${f1(cx + d * (W + 2))}" cy="${cy + 1}" r="4.8"/>`);
        p.over = `<path class="fu ol" d="M${cx - 6} ${f1(t + 3)}Q${cx - 5} ${f1(t - 7)} ${cx + 1} ${f1(t - 6)}Q${cx - 2} ${f1(t - 2)} ${cx + 3} ${f1(t - 3)}Q${cx + 7} ${f1(t - 1)} ${cx + 6} ${f1(t + 3)}Z"/>`;
        p.marks = `<path class="mz" d="M${cx} ${cy - 3}C${cx - 5} ${cy - 11} ${cx - 18} ${cy - 9} ${cx - 17} ${cy + 2}C${cx - 16} ${cy + 15} ${cx - 7} ${cy + 19} ${cx} ${cy + 19}C${cx + 7} ${cy + 19} ${cx + 16} ${cy + 15} ${cx + 17} ${cy + 2}C${cx + 18} ${cy - 9} ${cx + 5} ${cy - 11} ${cx} ${cy - 3}Z"/>`;
        p.muzzle = "";
        p.nose = `<circle class="nz" cx="${cx - 1.6}" cy="${cy + 7}" r="1"/><circle class="nz" cx="${cx + 1.6}" cy="${cy + 7}" r="1"/>`;
        break;
    }
    return p;
  }

  // face: half width, half height, how wide the jaw stays
  const FACE = { oval: [22, 25, 0.55], round: [24, 24, 0.78], long: [20.5, 27, 0.5], square: [23, 25, 0.9] };
  function facePath(W, H, j, cx, cy) {
    const t = cy - H, b = cy + H, l = cx - W, r = cx + W;
    return `M${cx} ${f1(t)}C${f1(cx + W * 0.78)} ${f1(t)} ${f1(r)} ${f1(cy - H * 0.55)} ${f1(r)} ${f1(cy - H * 0.05)}` +
      `C${f1(r)} ${f1(cy + H * 0.5)} ${f1(cx + W * j)} ${f1(b)} ${cx} ${f1(b)}` +
      `C${f1(cx - W * j)} ${f1(b)} ${f1(l)} ${f1(cy + H * 0.5)} ${f1(l)} ${f1(cy - H * 0.05)}` +
      `C${f1(l)} ${f1(cy - H * 0.55)} ${f1(cx - W * 0.78)} ${f1(t)} ${cx} ${f1(t)}Z`;
  }
  /** Hair as two layers: what sits behind the head and body (long hair, a bun, a scarf) and what sits on it. */
  function hairParts(s, W, H, cx, cy) {
    const t = cy - H;
    const L = cx - W, R = cx + W;
    // a cap of hair over the top of the head, "extra" above it, with its hairline at "line"
    const cap = (extra, line, cls = "hr ol") => {
      const top = f1(cy + 2 - (H + 2 + extra) / 0.75);
      return `<path class="${cls}" d="M${f1(L - 1.2)} ${cy + 2}C${f1(L - 4)} ${top} ${f1(R + 4)} ${top} ${f1(R + 1.2)} ${cy + 2}` +
        `C${f1(R - 1.5)} ${cy - 6} ${f1(cx + W * 0.55)} ${f1(line + 1)} ${cx} ${f1(line)}C${f1(cx - W * 0.55)} ${f1(line + 1)} ${f1(L + 1.5)} ${cy - 6} ${f1(L - 1.2)} ${cy + 2}Z"/>`;
    };
    const strands = `<path class="hrs" d="M${cx - 9} ${f1(t + 1)}q6-4 14-2M${cx - 15} ${f1(t + 5)}q5-5 12-5M${cx + 3} ${f1(t + 1.5)}q6-1 10 3"/>`;
    const rnd = seeded(s.id + s.hair);
    switch (s.hair) {
      case "short":
        return { back: "", front: cap(3, cy - 12) + strands };
      case "wavy": {
        let bumps = "";
        for (let k = 0; k <= 8; k++) {
          const a = ((212 + k * 14.5) * Math.PI) / 180;
          bumps += `<circle class="hr" cx="${f1(cx + (W - 1) * Math.cos(a))}" cy="${f1(cy - 3 + (H + 1) * Math.sin(a))}" r="${f1(3.4 + rnd() * 0.8)}"/>`;
        }
        return { back: "", front: `<g class="ol">${bumps}</g>` + cap(4, cy - 12.5) + bumps +
          `<path class="hr" d="M${cx - 11} ${cy - 11.5}q4 4.5 9.5 1q4.5 3 8.5-.5q-7-6.5-18-.5z"/>` + strands };
      }
      case "curly": {
        let curls = "";
        for (let row = 0; row < 5; row++) {
          const y = t - 6 + row * 3.9;
          const hw = W * (0.42 + row * 0.1);
          const n = Math.max(2, Math.round((hw * 2) / 4.4));
          for (let i = 0; i <= n; i++) {
            const x = cx - hw + (i * hw * 2) / n + (rnd() - 0.5) * 1.6;
            const tint = rnd() < 0.22;
            curls += `<circle class="${tint ? "curl curl2" : "curl"}" cx="${f1(x)}" cy="${f1(y + (rnd() - 0.5) * 1.6)}" r="${f1(2.8 + rnd() * 1)}"/>`;
          }
        }
        const mound = `<path class="hr ol" d="M${f1(cx - W * 0.92)} ${cy - 8}C${f1(L)} ${f1(t - 14)} ${f1(R)} ${f1(t - 14)} ${f1(cx + W * 0.92)} ${cy - 8}Q${cx} ${cy - 13} ${f1(cx - W * 0.92)} ${cy - 8}Z"/>`;
        return { back: "", front: cap(0, cy - 11, "hr fade") + mound + curls };
      }
      case "buzz":
        return { back: "", front: cap(1.2, cy - 13, "hr ol buzz") };
      case "side":
        return { back: "", front: cap(4, cy - 12) +
          `<path class="hr" d="M${f1(L)} ${cy - 6}Q${cx - 6} ${f1(t - 4)} ${f1(R + 1)} ${cy - 9}Q${cx + 4} ${cy - 15} ${f1(L)} ${cy - 6}Z"/>` +
          `<path class="hrs" d="M${cx - 9} ${f1(t + 1)}q8-3 18 1"/>` };
      case "long":
        return { back: `<path class="hr ol" d="M${f1(L - 2)} ${cy + 2}C${f1(L - 5)} ${f1(t - 8)} ${f1(R + 5)} ${f1(t - 8)} ${f1(R + 2)} ${cy + 2}L${f1(R + 5)} 95Q${cx} 99 ${f1(L - 5)} 95Z"/>`,
          front: cap(3, cy - 13) + `<path class="hrs" d="M${cx} ${f1(t - 2)}q-6 4-12 14M${cx} ${f1(t - 2)}q6 4 12 14"/>` };
      case "bun":
        return { back: `<circle class="hr ol" cx="${cx}" cy="${f1(t - 7)}" r="7.5"/>`, front: cap(3, cy - 12) + strands };
      case "ponytail":
        return { back: `<path class="hr ol" d="M${f1(R - 4)} ${f1(t + 6)}Q${f1(R + 12)} ${f1(t + 10)} ${f1(R + 8)} ${cy + 30}Q${f1(R + 2)} ${cy + 14} ${f1(R - 6)} ${f1(t + 12)}Z"/>`,
          front: cap(2, cy - 12) + strands };
      case "hijab":
        return { back: `<path class="hr ol" d="M${f1(L - 6)} ${cy}C${f1(L - 8)} ${f1(t - 10)} ${f1(R + 8)} ${f1(t - 10)} ${f1(R + 6)} ${cy}L${f1(R + 14)} 94Q${cx} 102 ${f1(L - 14)} 94Z"/>`,
          front: `<path class="hr ol" fill-rule="evenodd" d="M${f1(L - 5)} ${cy + 3}C${f1(L - 7)} ${f1(t - 9)} ${f1(R + 7)} ${f1(t - 9)} ${f1(R + 5)} ${cy + 3}` +
            `C${f1(R + 4)} ${f1(cy + H + 4)} ${f1(cx + W * 0.5)} ${f1(cy + H + 8)} ${cx} ${f1(cy + H + 8)}C${f1(cx - W * 0.5)} ${f1(cy + H + 8)} ${f1(L - 4)} ${f1(cy + H + 4)} ${f1(L - 5)} ${cy + 3}Z` +
            `M${f1(L + 1.5)} ${cy + 1}a${f1(W - 1.5)} ${f1(H - 1.5)} 0 1 0 ${f1(2 * W - 3)} 0a${f1(W - 1.5)} ${f1(H - 1.5)} 0 1 0 ${f1(-(2 * W - 3))} 0Z"/>` +
            `<path class="hrs" d="M${f1(L - 2)} ${cy + 10}q4 14 16 20"/>` };
      default:
        return { back: "", front: "" };
    }
  }
  function beardSvg(s, W, cx, cy, my) {
    if (s.beard === "none") return "";
    const lower = `M0 ${cy - 1}H${f1(cx - W + 2.5)}Q${f1(cx - W * 0.45)} ${cy + 9.5} ${cx} ${cy + 8.2}Q${f1(cx + W * 0.45)} ${cy + 9.5} ${f1(cx + W - 2.5)} ${cy - 1}H120V130H0Z`;
    const mouthHole = `M${cx - 7.8} ${my + 2}a7.8 4.4 0 1 0 15.6 0a7.8 4.4 0 1 0 -15.6 0Z`;
    const tache = `<path class="hr" d="M${cx - 7} ${my - 1.2}Q${cx} ${my - 5.2} ${cx + 7} ${my - 1.2}Q${cx} ${my - 2.6} ${cx - 7} ${my - 1.2}Z"/>`;
    if (s.beard === "moustache") return tache;
    if (s.beard === "goatee") return `<path class="hr" opacity=".8" fill-rule="evenodd" d="M${cx - 8} ${my}Q${cx - 8} ${my + 12} ${cx} ${my + 13}Q${cx + 8} ${my + 12} ${cx + 8} ${my}Q${cx} ${my + 2} ${cx - 8} ${my}Z${mouthHole}"/>` + tache;
    const op = { stubble: 0.32, short: 0.45, full: 0.85 }[s.beard];
    return `<path class="hr" opacity="${op}" fill-rule="evenodd" d="${lower}${mouthHole}"/>` + (s.beard === "stubble" ? "" : `<g opacity="${op}">${tache}</g>`);
  }
  const P_ACC = {
    none: () => "",
    phones: (W, t, cx, cy) => `<path class="band" d="M${f1(cx - W - 2)} ${cy + 1}C${f1(cx - W - 4)} ${f1(t - 12)} ${f1(cx + W + 4)} ${f1(t - 12)} ${f1(cx + W + 2)} ${cy + 1}"/>` +
      `<rect class="cup" x="${f1(cx - W - 5)}" y="${cy - 5}" width="7" height="13" rx="3.5"/><rect class="cup" x="${f1(cx + W - 2)}" y="${cy - 5}" width="7" height="13" rx="3.5"/>`,
    cap: (W, t, cx, cy) => `<path class="capc" d="M${f1(cx - W - 2)} ${cy - 8}C${f1(cx - W - 3)} ${f1(t - 16)} ${f1(cx + W + 3)} ${f1(t - 16)} ${f1(cx + W + 2)} ${cy - 8}Z"/>` +
      `<path class="capc" d="M${f1(cx - W - 3)} ${cy - 8}Q${cx} ${cy - 1} ${f1(cx + W + 3)} ${cy - 8}Q${cx} ${cy - 11} ${f1(cx - W - 3)} ${cy - 8}Z"/><circle class="dk" cx="${cx}" cy="${f1(t - 7.5)}" r="1.6"/>`,
    beanie: (W, t, cx, cy) => `<path class="bean" d="M${f1(cx - W - 2.5)} ${cy - 6}C${f1(cx - W - 3)} ${f1(t - 18)} ${f1(cx + W + 3)} ${f1(t - 18)} ${f1(cx + W + 2.5)} ${cy - 6}Z"/>` +
      `<rect class="bean2" x="${f1(cx - W - 3.5)}" y="${cy - 12}" width="${f1(2 * W + 7)}" height="7.5" rx="3"/>`,
  };
  const TORSO = "M27 128V104Q27 86 42 82Q51 80 60 80Q69 80 78 82Q93 86 93 104V128Z";
  function topSvg(s, id) {
    const shade = `<path d="${TORSO}" fill="url(#rb-shade)" opacity=".75"/>`;
    const neckSkin = (d) => `<path class="sk" d="${d}"/>`;
    const crew = neckSkin("M50.5 80.5Q60 88.5 69.5 80.5Z") + '<path class="rib" d="M50.5 81Q60 89 69.5 81"/>';
    let inner = "";
    const prints = (x) => (s.print === "chest" ? `<path class="prt" d="M${x} 107q1.5-4 3 0t3 0 3-.5 3-1M${x + 0.5} 111.5q6 1.5 12-1"/>` : "") +
      (s.print === "label" ? `<rect class="pcf" x="${x}" y="106" width="10" height="2.4" rx=".6"/>` : "") +
      (s.print === "band" ? `<rect class="pcf" x="0" y="99" width="120" height="9"/>` : "");
    if (s.top === "jacket") {
      // an open jacket over a T-shirt or a hoodie; the inner layer shows down the middle
      const under = s.layer === "hoodie" ? "t3" : "t2";
      inner = `<path class="${under}" d="${TORSO}"/>` + prints(54) +
        (s.layer === "hoodie" ? '<path class="t3s" d="M56 88.5v12M64 88.5v10"/>' : "") +
        '<path class="t1 ol" d="M0 70H50.5L52.5 96L49 130H0Z"/><path class="t1 ol" d="M120 70H69.5L67.5 96L71 130H120Z"/>' +
        '<path class="t1d" d="M50.5 80L44 93L51.5 99Z"/><path class="t1d" d="M69.5 80L76 93L68.5 99Z"/>' +
        '<path class="seam" d="M37 104h8M75 104h8"/>';
      const hood = s.layer === "hoodie" ? '<path class="t3 ol" d="M44 83Q45 75 60 75Q75 75 76 83Q68 87 60 87Q52 87 44 83Z"/>' : "";
      const collar = hood + `<path class="sk" d="M52 80.5Q60 87 68 80.5Z"/>` + (s.layer === "hoodie" ? `<path class="t2" d="M52.5 81.2Q60 87.2 67.5 81.2L66.5 83Q60 88.5 53.5 83Z"/>` : '<path class="seam" d="M52 81Q60 87.5 68 81"/>');
      return `<g clip-path="url(#${id}t)">${inner}${shade}</g><path class="ol" fill="none" d="${TORSO}"/>` + collar;
    }
    if (s.top === "puffer") {
      // zipped up, quilted, with a high collar; the layer under it shows at the neck
      inner = `<path class="t1" d="${TORSO}"/>` + [93, 102, 111, 120].map((y) => `<path class="qhl" d="M27 ${y - 4}H93"/><path class="quilt" d="M27 ${y}Q60 ${y + 2.5} 93 ${y}"/>`).join("") +
        '<path class="seam" d="M60 88V128"/>';
      const collar = '<path class="t2" d="M51.5 79Q60 84 68.5 79V84Q60 89 51.5 84Z"/><path class="t1 ol" d="M46 79Q47 85.5 49 89Q60 94.5 71 89Q73 85.5 74 79Q72 87 60 90Q48 87 46 79Z"/><path class="seam" d="M60 89V95"/>';
      return `<g clip-path="url(#${id}t)">${inner}${shade}</g><path class="ol" fill="none" d="${TORSO}"/>` + collar;
    }
    if (s.top === "twotone") {
      inner = `<path class="t2" d="${TORSO}"/><rect fill="url(#pp-knit)" x="0" y="100" width="120" height="30"/>` +
        `<rect class="t1" x="0" y="70" width="120" height="31"/><rect class="seam" x="0" y="100.4" width="120" height=".9"/>` +
        (s.print === "label" ? '<rect class="lbl" x="64" y="106" width="10" height="2.4" rx=".6"/><rect class="lbl" x="65" y="109.4" width="8" height="1.2" rx=".5"/>' : "");
    } else {
      inner = `<path class="t1" d="${TORSO}"/>` + (s.top === "sweater" ? `<rect fill="url(#pp-knit)" x="0" y="78" width="120" height="52"/>` : "");
      if (s.top === "hoodie") inner += '<path class="seam" d="M41 128V117Q60 111 79 117V128"/>';
      inner += prints(64);
    }
    let collar = crew;
    if (s.top === "hoodie") collar = neckSkin("M51 80.5Q60 89 69 80.5Z") + '<path class="hrim" d="M46 81.5Q60 97 74 81.5"/><path class="str" d="M55.5 88.5v13M64.5 88.5v11"/><circle class="seam" cx="55.5" cy="102" r="1.1"/><circle class="seam" cx="64.5" cy="100" r="1.1"/>';
    if (s.top === "shirt") collar = neckSkin("M53 80.5L60 89L67 80.5Z") + '<path class="t2 ol" d="M51 79.5L59 89L53 91Z"/><path class="t2 ol" d="M69 79.5L61 89L67 91Z"/><path class="seam" d="M60 90V128"/><circle class="seam" cx="61.6" cy="97" r=".6"/><circle class="seam" cx="61.6" cy="105" r=".6"/>';
    if (s.top === "tshirt") collar = neckSkin("M51 80.5Q60 87.5 69 80.5Z") + '<path class="seam" d="M51 81Q60 88 69 81"/>';
    return `<g clip-path="url(#${id}t)">${inner}${shade}</g><path class="ol" fill="none" d="${TORSO}"/>` + collar;
  }
  const arm = (cls, d, hx, hy, r = 4.6) => `<g class="pa ${cls}"><path class="slo" d="${d}"/><path class="slv" d="${d}"/><circle class="sk ol" cx="${hx}" cy="${hy}" r="${r}"/></g>`;
  const ARMS_P = {
    down: arm("dn l", "M34 88Q26 104 28 120", 28.5, 123) + arm("dn r", "M86 88Q94 104 92 120", 91.5, 123),
    type: arm("ty l", "M34 88Q26 104 31 111L43 114", 45, 114) + arm("ty r", "M86 88Q94 104 89 111L77 114", 75, 114),
    late: arm("rs r", "M86 88Q99 82 100 66L100 55", 100, 50.5, 5.2) + arm("ch r", "M86 88Q97 108 86 105L71 80", 68.5, 76.5) +
      arm("up l", "M34 88Q22 78 23 60", 23, 56) + arm("up r", "M86 88Q98 78 97 60", 97, 56),
  };
  const LAPTOP = '<g class="lap"><rect class="lapb" x="25" y="116" width="70" height="6" rx="2.5"/><path class="lapl" d="M33 117L36 95Q36.5 93 39 93H81Q83.5 93 84 95L87 117Z"/>' +
    '<circle class="glow" cx="60" cy="104" r="5"/><circle class="lapdot" cx="60" cy="104" r="2.8"/></g>';
  const TDOTS = '<g class="tdots"><circle cx="85" cy="36" r="1.7"/><circle cx="90.5" cy="28.5" r="2.5"/><circle cx="98" cy="19" r="3.6"/></g>';

  function personSvg(s) {
    const id = `pp${(++uid).toString(36)}${Math.random().toString(36).slice(2, 5)}`;
    const animal = s.species !== "human";
    const [W, H, j] = animal ? HEADS[s.species] : FACE[s.face];
    const cx = 60, cy = 46, t = cy - H;
    const face = facePath(W, H, j, cx, cy);
    const hair = animal ? { back: "", front: "" } : hairParts(s, W, H, cx, cy);
    const ap = animal ? animalParts(s, W, H, cx, cy) : null;
    const my = animal ? ap.my : cy + 12.5;
    const k = s.hs / 100;
    const headT = `translate(60 80) scale(${k}) translate(-60 -80)`;
    const ex = [cx - 8.5, cx + 8.5], ey = cy + 1;
    const bw = { thin: 1.3, medium: 1.9, thick: 2.7 }[s.brows];
    const pts = ex.map((x) => [x, ey]);
    const eyes = '<g class="eo"><g class="pu">' + pts.map(([x, y]) => `<ellipse class="ey" cx="${x}" cy="${y}" rx="2.5" ry="3.1"/><circle class="gl" cx="${f1(x + 0.9)}" cy="${f1(y - 1.1)}" r=".85"/>`).join("") + "</g></g>" +
      `<path class="eh" d="${pts.map(([x, y]) => `M${x - 3} ${y + 1}q3-3.6 6 0`).join("")}"/><path class="ef" d="${pts.map(([x, y]) => `M${x - 3} ${y + 0.5}h6`).join("")}"/>`;
    const brows = `<g class="brows"><path class="brow" stroke-width="${bw}" d="M${ex[0] - 4} ${cy - 4.6}q4-2.6 8-.6"/><path class="brow" stroke-width="${bw}" d="M${ex[1] + 4} ${cy - 4.6}q-4-2.6-8-.6"/></g>`;
    const mouths = {
      grin: `<path class="mouth" d="M52.8 ${my - 1}Q60 ${my} 67.2 ${my - 1}Q66 ${my + 6.5} 60 ${my + 6.5}Q54 ${my + 6.5} 52.8 ${my - 1}Z"/><path class="teeth" d="M54 ${my - 0.6}Q60 ${my + 0.3} 66 ${my - 0.6}L65.4 ${my + 1.6}Q60 ${my + 2.4} 54.6 ${my + 1.6}Z"/>`,
      smile: `<path class="lip" d="M53.5 ${my}Q60 ${my + 5} 66.5 ${my}"/>`,
      calm: `<path class="lip" d="M55.5 ${my + 1}Q60 ${my + 3} 64.5 ${my + 1}"/>`,
    };
    const mouth = `<g class="mth base">${mouths[s.smile]}</g><g class="mth grin">${mouths.grin}</g><g class="mth calm">${mouths.calm}</g>` +
      `<g class="mth o"><ellipse class="mouth" cx="60" cy="${my + 2}" rx="2.6" ry="3.2"/></g><g class="mth wavy"><path class="lip" d="M54 ${my + 2}q1.5-1.6 3 0t3 0 3 0 3 0"/></g>`;
    const glasses = s.glasses === "none" ? "" : s.glasses === "round"
      ? `<g class="gls">${pts.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5.3"/>`).join("")}<path fill="none" d="M${ex[0] + 5.3} ${ey}q3.2-2 6.4 0M${ex[0] - 5.3} ${ey - 1}L${f1(cx - W + 0.5)} ${ey - 2}M${ex[1] + 5.3} ${ey - 1}L${f1(cx + W - 0.5)} ${ey - 2}"/></g>`
      : `<g class="gls">${pts.map(([x, y]) => `<rect x="${x - 5.6}" y="${y - 4.3}" width="11.2" height="8.6" rx="2"/>`).join("")}<path fill="none" d="M${ex[0] + 5.6} ${ey - 1}h5.8M${ex[0] - 5.6} ${ey - 2}L${f1(cx - W + 0.5)} ${ey - 3}M${ex[1] + 5.6} ${ey - 2}L${f1(cx + W - 0.5)} ${ey - 3}"/></g>`;
    const ears = animal ? ap.ears : [cx - W + 0.5, cx + W - 0.5].map((x) => `<ellipse class="ear ol" cx="${f1(x)}" cy="${cy + 2}" rx="3.6" ry="5.4"/>`).join("");
    const whites = animal && ap.whites ? pts.map(([x, y]) => `<circle class="ewh" cx="${x}" cy="${y}" r="3.9"/>`).join("") : "";
    const out = `<svg class="robot person${animal ? " animal sp-" + s.species + (isSea(s.species) ? " sea" : "") : ""}" viewBox="0 0 120 130" aria-hidden="true">` +
      `<defs>${s.top === "twotone" ? `<linearGradient id="${id}s" gradientUnits="userSpaceOnUse" x1="0" y1="70" x2="0" y2="130"><stop offset=".5" class="st1"/><stop offset=".5" class="st2"/></linearGradient>` : ""}<clipPath id="${id}t"><path d="${animal ? bodyPath(s.species) : TORSO}"/></clipPath><clipPath id="${id}f"><path d="${face}"/></clipPath></defs>` +
      `<ellipse class="shd" cx="60" cy="125" rx="34" ry="4.5"/>` +
      `<circle class="pulse" cx="60" cy="70" r="54"/>` +
      `<g class="bod">` +
      `<g transform="${headT}">${hair.back}</g>` +
      (!animal && s.top === "hoodie" ? '<path class="t1 ol" d="M37 86Q39 73 60 73Q81 73 83 86Q71 92 60 92Q49 92 37 86Z"/><path d="M37 86Q39 73 60 73Q81 73 83 86Q71 92 60 92Q49 92 37 86Z" fill="#000" opacity=".22"/>' : "") +
      (animal ? animalBody(s, id) : `<path class="sk ol" d="M53 60V84H67V60Z"/><path class="skd" opacity=".55" d="M53 68Q60 77 67 68V84H53Z"/>` + topSvg(s, id)) +
      (!animal && s.top === "twotone" ? (ARMS_P.down + ARMS_P.type).replace(/class="slv"/g, `class="slv" style="stroke:url(#${id}s)"`) : ARMS_P.down + ARMS_P.type) + LAPTOP +
      `<g class="hd"><g transform="${headT}">` + (animal ? ap.back : "") + ears +
      `<path class="sk ol" d="${face}"/>` + (animal ? `<g clip-path="url(#${id}f)">${ap.marks}</g>` : "") +
      `<path d="${face}" fill="url(#rb-shade)" opacity=".45"/><path d="${face}" fill="url(#rb-light)" opacity=".3"/>` +
      (animal ? ap.muzzle + ap.nose + (ap.over || "") : `<g clip-path="url(#${id}f)">${beardSvg(s, W, cx, cy, my)}</g><path class="nose" d="M60.8 ${cy + 3}q1.6 4.2-.6 5.4"/>`) +
      `<circle class="blush" cx="${cx - 12}" cy="${cy + 7}" r="3.2"/><circle class="blush" cx="${cx + 12}" cy="${cy + 7}" r="3.2"/>` +
      whites + mouth + eyes + brows + glasses + hair.front + P_ACC[s.acc](W, t, cx, cy) +
      `</g></g>` + ARMS_P.late +
      `<g class="pres"><circle class="glow" cx="28" cy="22" r="6.5"/><circle class="bulb" cx="28" cy="22" r="3.8"/></g>` +
      TDOTS + STEAM + BROOM + GEAR + `</g>` + ZZZ + CONFETTI + `</svg>`;
    return out;
  }

  // ---------- stick figures and balls ----------
  // Both use the teammates' pose classes (pa dn/ty/rs/ch/up, mth, lap, hd), so every state looks the same way.
  const HATS = { none: "Nothing", cap: "Cap", tophat: "Top hat", beanie: "Beanie", bow: "Bow", spikes: "Spiky hair", curl: "Curl of hair",
    crown: "Crown", party: "Party hat", headband: "Headband", sprout: "Sprout", antenna: "Antenna" };
  const STICK = {
    hat: HATS,
    face: { dots: "Dot eyes", big: "Big eyes", glasses: "Glasses", shades: "Sunglasses", wink: "Winking" },
    head: { outline: "Outlined head", filled: "Filled head" },
    extra: { none: "Nothing", scarf: "Scarf", tie: "Tie", cape: "Cape", bag: "Satchel" },
    build: { normal: "Normal", tall: "Tall", short: "Short", bighead: "Big head" },
    line: { thin: "Thin lines", normal: "Normal lines", bold: "Bold lines" },
  };
  const BALL = {
    pattern: { plain: "Plain", stripes: "Stripes", band: "Band", spots: "Spots", soccer: "Football", beach: "Beach ball", basket: "Basketball", tennis: "Tennis ball", swirl: "Swirl" },
    eyes: { big: "Big eyes", small: "Small eyes", sleepy: "Sleepy eyes", one: "One big eye" },
    hat: HATS,
    limbs: { sticks: "Little arms and feet", feet: "Feet only", none: "No arms or feet" },
  };
  const G_RANGES = { bs: [80, 115, 100] };
  const STICK_DEF = { hat: "none", face: "dots", head: "outline", extra: "none", build: "normal", line: "normal" };
  const BALL_DEF = { pattern: "plain", eyes: "big", hat: "none", limbs: "sticks" };
  const idOf = (s, d) => String(s.id || d).replace(/[^\w.-]/g, "").slice(0, 60) || d;
  const light = (hex) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 140; };
  function cleanStick(s) {
    const out = { kind: "stick", id: idOf(s, "stick"), name: String(s.name || "Stick").slice(0, 40), enabled: s.enabled !== false, archived: s.archived === true };
    for (const k of Object.keys(STICK)) out[k] = pick(STICK[k], s[k], STICK_DEF[k]);
    out.ink = colour(s.ink, "#1d1a20");
    out.headc = colour(s.headc, "#ffffff");
    out.hc = colour(s.hc, "#e95420");
    out.xc = colour(s.xc, "#2f5fd0");
    // eyes and mouth: ink on an outlined head, the head colour on a filled one
    out.eye = out.head === "filled" ? out.headc : out.ink;
    out.c1 = out.ink; out.c2 = out.hc; out.c3 = out.xc;
    return out;
  }
  function cleanBall(s) {
    const out = { kind: "ball", id: idOf(s, "ball"), name: String(s.name || "Ball").slice(0, 40), enabled: s.enabled !== false, archived: s.archived === true };
    for (const k of Object.keys(BALL)) out[k] = pick(BALL[k], s[k], BALL_DEF[k]);
    out.c1 = colour(s.c1, "#ff5a5a");
    out.c2 = colour(s.c2, "#ffffff");
    out.c3 = colour(s.c3, "#2a2228");
    out.hc = colour(s.hc, "#2f5fd0");
    out.eye = colour(s.eye, "#1a1418");
    out.bs = num(s.bs, G_RANGES.bs);
    return out;
  }

  /** A hat or hair on a head of radius hr centred at (60, hy). */
  function hatSvg(hat, hy, hr) {
    const X = (k) => f1(60 + hr * k), Y = (k) => f1(hy + hr * k), r = (k) => f1(hr * k);
    switch (hat) {
      case "cap":
        return `<path class="hcf ol" d="M${X(-1.02)} ${Y(-0.2)}A${r(1.02)} ${r(1.02)} 0 0 1 ${X(1.02)} ${Y(-0.2)}Z"/>` +
          `<path class="hcd ol" d="M${X(0.3)} ${Y(-0.32)}Q${X(1.6)} ${Y(-0.38)} ${X(1.75)} ${Y(-0.1)}Q${X(1)} ${Y(-0.02)} ${X(0.3)} ${Y(-0.18)}Z"/>`;
      case "tophat":
        return `<rect class="hk ol" x="${X(-0.7)}" y="${Y(-2.1)}" width="${r(1.4)}" height="${r(1.3)}" rx="1.2"/><rect class="hcf" x="${X(-0.7)}" y="${Y(-1.1)}" width="${r(1.4)}" height="${r(0.26)}"/>` +
          `<rect class="hk ol" x="${X(-1.15)}" y="${Y(-0.92)}" width="${r(2.3)}" height="${r(0.2)}" rx="1"/>`;
      case "beanie":
        return `<path class="hcf ol" d="M${X(-1.05)} ${Y(-0.25)}Q${X(-1.05)} ${Y(-1.45)} 60 ${Y(-1.45)}Q${X(1.05)} ${Y(-1.45)} ${X(1.05)} ${Y(-0.25)}Z"/>` +
          `<rect class="hcd ol" x="${X(-1.1)}" y="${Y(-0.48)}" width="${r(2.2)}" height="${r(0.32)}" rx="${r(0.12)}"/><circle class="hcd ol" cx="60" cy="${Y(-1.5)}" r="${r(0.24)}"/>`;
      case "bow": {
        const cx = 60 + hr * 0.62, cy = hy - hr * 0.82;
        return `<path class="hcf ol" d="M${f1(cx)} ${f1(cy)}l${r(-0.55)} ${r(-0.36)}v${r(0.72)}ZM${f1(cx)} ${f1(cy)}l${r(0.55)} ${r(-0.36)}v${r(0.72)}Z"/><circle class="hcd ol" cx="${f1(cx)}" cy="${f1(cy)}" r="${r(0.15)}"/>`;
      }
      case "spikes": {
        let d = "";
        for (let k = 0; k <= 6; k++) {
          const a = ((200 + k * (140 / 6)) * Math.PI) / 180, b = a + ((70 / 6) * Math.PI) / 180;
          d += `${k ? "L" : "M"}${f1(60 + hr * 0.98 * Math.cos(a))} ${f1(hy + hr * 0.98 * Math.sin(a))}`;
          if (k < 6) d += `L${f1(60 + hr * 1.55 * Math.cos(b))} ${f1(hy + hr * 1.55 * Math.sin(b))}`;
        }
        return `<path class="hair" d="${d}Z"/>`;
      }
      case "curl":
        return `<path class="hairl" d="M60 ${Y(-1)}q-1 ${r(-0.5)} ${r(0.35)} ${r(-0.55)}q${r(0.3)} 0 ${r(0.2)} ${r(0.3)}"/>`;
      case "crown":
        return `<path class="gold" d="M${X(-0.75)} ${Y(-0.72)}L${X(-0.85)} ${Y(-1.5)}L${X(-0.4)} ${Y(-1.08)}L60 ${Y(-1.65)}L${X(0.4)} ${Y(-1.08)}L${X(0.85)} ${Y(-1.5)}L${X(0.75)} ${Y(-0.72)}Z"/><circle class="hcf" cx="60" cy="${Y(-0.95)}" r="${r(0.13)}"/>`;
      case "party":
        return `<path class="hcf ol" d="M${X(-0.55)} ${Y(-0.8)}L${X(0.15)} ${Y(-2.1)}L${X(0.65)} ${Y(-0.72)}Z"/><path class="pstr" d="M${X(-0.32)} ${Y(-1.22)}l${r(0.72)} ${r(0.06)}M${X(-0.1)} ${Y(-1.62)}l${r(0.42)} ${r(0.04)}"/><circle class="wht ol" cx="${X(0.15)}" cy="${Y(-2.12)}" r="${r(0.16)}"/>`;
      case "headband":
        return `<path class="hcs" stroke-width="${r(0.26)}" d="M${X(-1)} ${Y(-0.38)}Q60 ${Y(-0.62)} ${X(1)} ${Y(-0.38)}"/><path class="hcs" stroke-width="${r(0.15)}" d="M${X(0.95)} ${Y(-0.4)}l${r(0.5)} ${r(0.18)}M${X(0.95)} ${Y(-0.36)}l${r(0.42)} ${r(0.45)}"/>`;
      case "sprout":
        return `<path class="stemg" d="M60 ${Y(-0.98)}q1 ${r(-0.3)} 0 ${r(-0.5)}"/><ellipse class="leaf" cx="${X(-0.22)}" cy="${Y(-1.55)}" rx="${r(0.26)}" ry="${r(0.12)}" transform="rotate(-25 ${X(-0.22)} ${Y(-1.55)})"/><ellipse class="leaf" cx="${X(0.22)}" cy="${Y(-1.6)}" rx="${r(0.26)}" ry="${r(0.12)}" transform="rotate(25 ${X(0.22)} ${Y(-1.6)})"/>`;
      case "antenna":
        return `<path class="antl" d="M60 ${Y(-0.98)}V${Y(-1.55)}"/><circle class="hcf ol" cx="60" cy="${Y(-1.62)}" r="${r(0.15)}"/>`;
      default:
        return "";
    }
  }
  /** The five mouths every state picks from, centred at (60, my), half width w, height scale k. */
  function mouthSet(my, w, k, base) {
    const m = {
      smile: `<path class="mln" d="M${f1(60 - w)} ${f1(my - k * 0.05)}Q60 ${f1(my + k * 0.3)} ${f1(60 + w)} ${f1(my - k * 0.05)}"/>`,
      grin: `<path class="mfl" d="M${f1(60 - w)} ${f1(my - k * 0.08)}Q60 ${f1(my - k * 0.02)} ${f1(60 + w)} ${f1(my - k * 0.08)}Q${f1(60 + w * 0.8)} ${f1(my + k * 0.38)} 60 ${f1(my + k * 0.38)}Q${f1(60 - w * 0.8)} ${f1(my + k * 0.38)} ${f1(60 - w)} ${f1(my - k * 0.08)}Z"/>`,
      calm: `<path class="mln" d="M${f1(60 - w * 0.6)} ${f1(my + k * 0.05)}Q60 ${f1(my + k * 0.15)} ${f1(60 + w * 0.6)} ${f1(my + k * 0.05)}"/>`,
    };
    return `<g class="mth base">${m[base] || m.smile}</g><g class="mth grin">${m.grin}</g><g class="mth calm">${m.calm}</g>` +
      `<g class="mth o"><ellipse class="mfl" cx="60" cy="${f1(my + k * 0.12)}" rx="${f1(k * 0.1)}" ry="${f1(k * 0.14)}"/></g>` +
      `<g class="mth wavy"><path class="mln" d="M${f1(60 - w)} ${f1(my + k * 0.1)}q${f1(w / 4)} ${f1(-k * 0.12)} ${f1(w / 2)} 0t${f1(w / 2)} 0 ${f1(w / 2)} 0 ${f1(w / 2)} 0"/></g>`;
  }
  const closedEyes = (xs, y, w) => `<path class="eh" d="${xs.map((x) => `M${f1(x - w)} ${f1(y + w * 0.3)}q${f1(w)} ${f1(-w * 1.3)} ${f1(2 * w)} 0`).join("")}"/>` +
    `<path class="ef" d="${xs.map((x) => `M${f1(x - w)} ${f1(y)}h${f1(2 * w)}`).join("")}"/>`;
  const STATUS = `<g class="pres"><circle class="glow" cx="28" cy="22" r="6.5"/><circle class="bulb" cx="28" cy="22" r="3.8"/></g>`;

  const STICK_BUILD = { normal: [12, 30, 54, 86], tall: [10.5, 22, 44, 84], short: [12, 46, 68, 96], bighead: [17, 36, 63, 92] }; // head radius, head y, shoulders, hips
  const LW = { thin: 2.6, normal: 3.6, bold: 5 };
  const STICK_K = 1; // stick figures stand twice as tall as a ball of normal size (see BALL_R)
  function stickSvg(s) {
    const [hr, hy, sy, py] = STICK_BUILD[s.build];
    const ny = hy + hr;
    const ln = (d) => `<path class="ln" d="${d}"/>`;
    const arm = (cls, d, origin) => `<g class="pa ${cls}"${origin ? ` style="transform-origin:60px ${sy}px"` : ""}>${ln(d)}</g>`;
    const down = arm("dn l", `M60 ${sy}Q50 ${sy + 12} 45 ${sy + 26}`) + arm("dn r", `M60 ${sy}Q70 ${sy + 12} 75 ${sy + 26}`);
    const type = arm("ty l", `M60 ${sy}Q44 ${sy + 14} 50 ${py - 6}`) + arm("ty r", `M60 ${sy}Q76 ${sy + 14} 70 ${py - 6}`);
    const late = arm("rs r", `M60 ${sy}Q74 ${sy - 2} 78 ${sy - 20}`, true) + arm("ch r", `M60 ${sy}Q80 ${sy + 8} ${f1(60 + hr * 0.45)} ${f1(hy + hr * 0.92)}`) +
      arm("up l", `M60 ${sy}Q50 ${sy - 6} 44 ${sy - 22}`) + arm("up r", `M60 ${sy}Q70 ${sy - 6} 76 ${sy - 22}`);
    const lap = `<g class="lap"><rect class="lapb" x="38" y="${py - 3}" width="44" height="4" rx="1.5"/><path class="lapl" d="M42 ${py - 2}L44.5 ${py - 22}H75.5L78 ${py - 2}Z"/>` +
      `<circle class="glow" cx="60" cy="${py - 12}" r="3.4"/><circle class="lapdot" cx="60" cy="${py - 12}" r="1.9"/></g>`;
    const ex = [60 - hr * 0.38, 60 + hr * 0.38], ey = hy - hr * 0.08;
    let eyes;
    if (s.face === "big") {
      eyes = `<g class="eo"><g class="pu">` + ex.map((x) => `<ellipse class="scw" cx="${f1(x)}" cy="${f1(ey)}" rx="${f1(hr * 0.21)}" ry="${f1(hr * 0.26)}"/><circle class="pup" cx="${f1(x + hr * 0.04)}" cy="${f1(ey + hr * 0.05)}" r="${f1(hr * 0.11)}"/>`).join("") + "</g></g>";
    } else if (s.face === "wink") {
      eyes = `<g class="eo"><circle class="ey" cx="${f1(ex[0])}" cy="${f1(ey)}" r="${f1(hr * 0.11)}"/><path class="mln" d="M${f1(ex[1] - hr * 0.16)} ${f1(ey + hr * 0.04)}q${f1(hr * 0.16)} ${f1(-hr * 0.2)} ${f1(hr * 0.32)} 0"/></g>`;
    } else {
      eyes = `<g class="eo"><g class="pu">` + ex.map((x) => `<circle class="ey" cx="${f1(x)}" cy="${f1(ey)}" r="${f1(hr * 0.11)}"/>`).join("") + "</g></g>";
    }
    eyes += closedEyes(ex, ey, hr * 0.17);
    const over = s.face === "glasses"
      ? `<g class="gl2">${ex.map((x) => `<circle cx="${f1(x)}" cy="${f1(ey)}" r="${f1(hr * 0.26)}"/>`).join("")}<path d="M${f1(ex[0] + hr * 0.26)} ${f1(ey)}h${f1(ex[1] - ex[0] - hr * 0.52)}"/></g>`
      : s.face === "shades"
        ? `<path class="shades" d="M${f1(60 - hr * 0.8)} ${f1(ey - hr * 0.22)}H${f1(60 + hr * 0.8)}V${f1(ey)}Q${f1(60 + hr * 0.45)} ${f1(ey + hr * 0.36)} ${f1(60 + hr * 0.08)} ${f1(ey)}H${f1(60 - hr * 0.08)}Q${f1(60 - hr * 0.45)} ${f1(ey + hr * 0.36)} ${f1(60 - hr * 0.8)} ${f1(ey)}Z"/><path class="shine" d="M${f1(60 - hr * 0.6)} ${f1(ey - hr * 0.1)}l${f1(hr * 0.18)} ${f1(-hr * 0.06)}M${f1(60 + hr * 0.25)} ${f1(ey - hr * 0.1)}l${f1(hr * 0.18)} ${f1(-hr * 0.06)}"/>`
        : "";
    const X = { scarf: `<path class="xcf ol" d="M${f1(60 - hr * 0.6)} ${f1(ny - 1)}Q60 ${f1(ny + 4)} ${f1(60 + hr * 0.6)} ${f1(ny - 1)}L${f1(60 + hr * 0.65)} ${f1(ny + 3.5)}Q60 ${f1(ny + 8.5)} ${f1(60 - hr * 0.65)} ${f1(ny + 3.5)}Z"/><path class="xcf ol" d="M${f1(60 + hr * 0.2)} ${f1(ny + 4)}l3 12l-4.5 1l-1.5-12Z"/>`,
      tie: `<path class="xcf ol" d="M57.5 ${f1(ny + 1)}h5l-1 3l2.5 14l-4 4l-4-4l2.5-14Z"/>`,
      bag: `<path class="xcs" d="M60 ${sy}L72 ${py - 6}"/><rect class="xcf ol" x="67" y="${py - 9}" width="12" height="10" rx="2"/><path class="xcd" d="M67 ${py - 6}h12"/>` };
    const cape = s.extra === "cape" ? `<path class="xcf ol" d="M54 ${sy - 2}Q60 ${sy - 5} 66 ${sy - 2}L79 ${py + 12}Q60 ${py + 17} 41 ${py + 12}Z"/>` : "";
    return `<svg class="robot person stick${s.head === "filled" ? " fh" : ""}" viewBox="0 0 120 130" aria-hidden="true" style="--lw:${LW[s.line]}">` +
      `<ellipse class="shd" cx="60" cy="124.5" rx="18" ry="3.2"/><circle class="pulse" cx="60" cy="70" r="54"/>` +
      `<g transform="translate(60 124) scale(${STICK_K}) translate(-60 -124)"><g class="bod">` + cape + ln(`M60 ${py}L49 123h-4M60 ${py}L71 123h4`) + ln(`M60 ${ny}L60 ${py}`) + (X[s.extra] || "") + down + type + lap +
      `<g class="hd" style="transform-origin:60px ${ny}px"><circle class="hdc" cx="60" cy="${hy}" r="${hr}"/>` + eyes +
      mouthSet(hy + hr * 0.45, hr * 0.38, hr, s.face === "shades" ? "calm" : "smile") + over + hatSvg(s.hat, hy, hr) + `</g>` + late +
      STATUS + TDOTS + STEAM + BROOM + `</g></g>` + ZZZ + CONFETTI + `</svg>`;
  }

  const BALL_R = 23.5; // a normal ball with feet is about half a stick figure's height
  function ballSvg(s) {
    const id = `bl${(++uid).toString(36)}${Math.random().toString(36).slice(2, 5)}`;
    const R = BALL_R * s.bs / 100;
    const cy = (s.limbs === "none" ? 124 : 119.5) - R;
    const X = (k) => f1(60 + R * k), Y = (k) => f1(cy + R * k), r = (k) => f1(R * k);
    const lens = (a, b, cls) => `<path class="${cls}" d="M60 ${Y(-1)}Q${X(a)} ${f1(cy)} 60 ${Y(1)}Q${X(b)} ${f1(cy)} 60 ${Y(-1)}Z"/>`;
    const pent = (x, y, pr) => `<path class="bp" d="M${[0, 1, 2, 3, 4].map((i) => { const a = ((-90 + i * 72) * Math.PI) / 180; return `${f1(x + pr * Math.cos(a))} ${f1(y + pr * Math.sin(a))}`; }).join("L")}Z"/>`;
    let pattern = "";
    switch (s.pattern) {
      case "stripes": pattern = [-0.55, 0.05, 0.62].map((k) => `<rect class="bp" x="0" y="${f1(cy + k * R - R * 0.1)}" width="120" height="${r(0.2)}"/>`).join(""); break;
      case "band": pattern = `<rect class="bp" x="0" y="${Y(0.42)}" width="120" height="${r(0.32)}"/>`; break;
      case "spots": pattern = [[-0.6, -0.5, 0.16], [0.55, -0.62, 0.13], [0.66, 0.3, 0.17], [-0.68, 0.38, 0.14], [0.05, 0.78, 0.15], [-0.15, -0.88, 0.1]].map(([a, b, c]) => `<circle class="bp" cx="${X(a)}" cy="${Y(b)}" r="${r(c)}"/>`).join(""); break;
      case "soccer": pattern = pent(60, cy + R * 0.74, R * 0.24) + pent(60 - R * 0.86, cy - R * 0.12, R * 0.22) + pent(60 + R * 0.86, cy - R * 0.12, R * 0.22) + pent(60 - R * 0.5, cy - R * 0.86, R * 0.2) + pent(60 + R * 0.5, cy - R * 0.86, R * 0.2); break;
      case "beach": pattern = lens(-2, -1, "bp") + lens(-0.6, 0.6, "bpy") + lens(1, 2, "bpb"); break;
      case "basket": pattern = `<path class="bps" d="M60 ${Y(-1)}V${Y(1)}M${X(-1)} ${f1(cy)}H${X(1)}M${X(-0.78)} ${Y(-0.68)}Q${X(-0.25)} ${f1(cy)} ${X(-0.78)} ${Y(0.68)}M${X(0.78)} ${Y(-0.68)}Q${X(0.25)} ${f1(cy)} ${X(0.78)} ${Y(0.68)}"/>`; break;
      case "tennis": pattern = `<path class="bps tn" d="M${X(-0.95)} ${Y(-0.5)}Q${X(-0.15)} ${f1(cy)} ${X(-0.95)} ${Y(0.5)}M${X(0.95)} ${Y(-0.5)}Q${X(0.15)} ${f1(cy)} ${X(0.95)} ${Y(0.5)}"/>`; break;
      case "swirl": {
        let d = `M60 ${f1(cy)}`, x = 60;
        for (let i = 1; i <= 8; i++) { const ri = R * 0.12 * i; const nx = x + (i % 2 ? 2 : -2) * ri; d += `A${f1(ri)} ${f1(ri)} 0 0 1 ${f1(nx)} ${f1(cy)}`; x = nx; }
        pattern = `<path class="bps sw" d="${d}"/>`; break;
      }
    }
    const ex = s.eyes === "one" ? [60] : [60 - R * 0.3, 60 + R * 0.3];
    const ey = cy - R * (s.eyes === "one" ? 0.18 : 0.12);
    const sr = s.eyes === "one" ? R * 0.28 : R * 0.17;
    let eyes;
    if (s.eyes === "small") eyes = `<g class="eo"><g class="pu">${ex.map((x) => `<circle class="ey" cx="${f1(x)}" cy="${f1(ey)}" r="${r(0.075)}"/>`).join("")}</g></g>`;
    else eyes = `<g class="eo"><g class="pu">${ex.map((x) => `<circle class="scw" cx="${f1(x)}" cy="${f1(ey)}" r="${f1(sr)}"/><circle class="ey" cx="${f1(x + sr * 0.15)}" cy="${f1(ey + sr * 0.12)}" r="${f1(sr * 0.52)}"/><circle class="gl" cx="${f1(x + sr * 0.35)}" cy="${f1(ey - sr * 0.15)}" r="${f1(sr * 0.2)}"/>`).join("")}</g>` +
      (s.eyes === "sleepy" ? ex.map((x) => `<path class="bld" d="M${f1(x - sr - 0.6)} ${f1(ey)}A${f1(sr + 0.6)} ${f1(sr + 0.6)} 0 0 1 ${f1(x + sr + 0.6)} ${f1(ey)}Z"/>`).join("") : "") + `</g>`;
    eyes += closedEyes(ex, ey, s.eyes === "small" ? R * 0.12 : sr * 0.85);
    // arms from the sides of the ball, hands as little dots
    const L = [60 - R * 0.97, cy + R * 0.12], Rt = [60 + R * 0.97, cy + R * 0.12];
    const limb = (cls, [x, y], cx2, cy2, ex2, ey2, origin) => `<g class="pa ${cls}"${origin ? ` style="transform-origin:${f1(x)}px ${f1(y)}px"` : ""}><path class="lb" d="M${f1(x)} ${f1(y)}Q${f1(cx2)} ${f1(cy2)} ${f1(ex2)} ${f1(ey2)}"/><circle class="lbf" cx="${f1(ex2)}" cy="${f1(ey2)}" r="2.6"/></g>`;
    const arms = s.limbs === "sticks";
    const down = arms ? limb("dn l", L, L[0] - 5, L[1] + 6, L[0] - 6, L[1] + 15) + limb("dn r", Rt, Rt[0] + 5, Rt[1] + 6, Rt[0] + 6, Rt[1] + 15) +
      limb("ty l", L, L[0] - 4, L[1] + 12, 50, 117) + limb("ty r", Rt, Rt[0] + 4, Rt[1] + 12, 70, 117) : "";
    const late = arms ? limb("rs r", Rt, Rt[0] + 9, Rt[1] - 2, Rt[0] + 11, Rt[1] - 17, true) + limb("ch r", Rt, Rt[0] + 6, Rt[1] + 12, 60 + R * 0.5, cy + R * 0.46) +
      limb("up l", L, L[0] - 7, L[1] - 6, L[0] - 9, L[1] - 19) + limb("up r", Rt, Rt[0] + 7, Rt[1] - 6, Rt[0] + 9, Rt[1] - 19) : "";
    const feet = s.limbs === "none" ? "" : [-1, 1].map((d) => `<ellipse class="lbf" cx="${X(d * 0.42)}" cy="121.3" rx="${r(0.24)}" ry="3"/>`).join("");
    const lap = '<g class="lap"><rect class="lapb" x="40" y="120" width="40" height="4" rx="2"/><path class="lapl" d="M44 121L45.5 107H74.5L76 121Z"/><circle class="glow" cx="60" cy="114" r="3.2"/><circle class="lapdot" cx="60" cy="114" r="1.8"/></g>';
    const hv = R * 0.55;
    return `<svg class="robot person ball" viewBox="0 0 120 130" aria-hidden="true">` +
      `<defs><clipPath id="${id}c"><circle cx="60" cy="${f1(cy)}" r="${f1(R)}"/></clipPath></defs>` +
      `<ellipse class="shd" cx="60" cy="124.5" rx="${r(0.85)}" ry="3.6"/><circle class="pulse" cx="60" cy="70" r="54"/>` +
      `<g class="bod">` + feet + down +
      `<circle class="bl" cx="60" cy="${f1(cy)}" r="${f1(R)}"/><g clip-path="url(#${id}c)">${pattern}<circle cx="60" cy="${f1(cy)}" r="${f1(R)}" fill="url(#rb-shade)" opacity=".55"/></g>` +
      `<circle class="bo" cx="60" cy="${f1(cy)}" r="${f1(R)}"/><ellipse class="bhl" cx="${X(-0.42)}" cy="${Y(-0.5)}" rx="${r(0.22)}" ry="${r(0.12)}" transform="rotate(-35 ${X(-0.42)} ${Y(-0.5)})"/>` +
      `<circle class="blush" cx="${X(-0.56)}" cy="${Y(0.18)}" r="${r(0.09)}"/><circle class="blush" cx="${X(0.56)}" cy="${Y(0.18)}" r="${r(0.09)}"/>` +
      eyes + mouthSet(cy + R * 0.34, R * 0.2, R * 0.5, "smile") + hatSvg(s.hat, cy - R + hv, hv) + lap + late +
      STATUS + TDOTS + STEAM + BROOM + `</g>` + ZZZ + CONFETTI + `</svg>`;
  }

  const STICK_NAMES = ["Scribble", "Doodle", "Twiggy", "Inky", "Sketch", "Noodle", "Pip", "Dash", "Lanky", "Squiggle", "Zig", "Matchstick"];
  const BALL_NAMES = ["Bounce", "Boing", "Rolly", "Marble", "Orbit", "Dot", "Bubbles", "Pong", "Jelly", "Puff"];
  const INKS = ["#1d1a20", "#1d1a20", "#2f5fd0", "#e95420", "#2f6f6b", "#6f4bd8", "#c8143f", "#5a3e2b", "#f4f1ea"];
  const BRIGHT = ["#ff5a5a", "#ff9f43", "#f6c344", "#3ecf8e", "#6f9bff", "#b28cff", "#ff6f9f", "#2f6f6b", "#e95420", "#f7f7f2"];
  const rnd = (a) => a[Math.floor(Math.random() * a.length)];
  function randomStick(taken) {
    const used = new Set(taken || []), name = STICK_NAMES.find((n) => !used.has(n) && Math.random() < 0.5) || rnd(STICK_NAMES);
    const ink = rnd(INKS);
    return cleanStick({ id: name.toLowerCase() + "-" + Math.random().toString(36).slice(2, 6), name, ink, headc: ink === "#f4f1ea" ? "#2c001e" : "#ffffff",
      hat: Math.random() < 0.75 ? rnd(Object.keys(HATS).slice(1)) : "none", face: rnd(Object.keys(STICK.face)), head: Math.random() < 0.25 ? "filled" : "outline",
      extra: Math.random() < 0.55 ? rnd(Object.keys(STICK.extra).slice(1)) : "none", build: rnd(Object.keys(STICK.build)), line: rnd(Object.keys(STICK.line)),
      hc: rnd(BRIGHT), xc: rnd(BRIGHT), enabled: true });
  }
  function randomBall(taken) {
    const used = new Set(taken || []), name = BALL_NAMES.find((n) => !used.has(n) && Math.random() < 0.5) || rnd(BALL_NAMES);
    const c1 = rnd(BRIGHT);
    return cleanBall({ id: name.toLowerCase() + "-" + Math.random().toString(36).slice(2, 6), name, c1, c2: rnd(BRIGHT.filter((c) => c !== c1)), c3: "#2a2228",
      pattern: rnd(Object.keys(BALL.pattern)), eyes: rnd(Object.keys(BALL.eyes)), hat: Math.random() < 0.5 ? rnd(Object.keys(HATS).slice(1)) : "none",
      limbs: rnd(["sticks", "sticks", "feet", "none"]), hc: rnd(BRIGHT), bs: Math.round(85 + Math.random() * 30), enabled: true });
  }

  // ---------- toys: original toy-box characters (generic toys, not any film's characters) ----------
  const TOY = {
    type: { teddy: "Teddy bear", soldier: "Tin soldier", duck: "Rubber duck", jack: "Jack-in-the-box", windup: "Wind-up robot", ragdoll: "Rag doll", top: "Spinning top", block: "Letter block" },
    eyes: { button: "Button eyes", big: "Big eyes", dots: "Dot eyes" },
    hat: HATS,
  };
  // three more families drawn the same way, each an original design (no film characters)
  const REEF = { type: { puffer: "Pufferfish", seahorse: "Seahorse", octopus: "Octopus" }, eyes: { big: "Big eyes", dots: "Dot eyes" }, hat: HATS };
  const MONSTER = { type: { shaggy: "Shaggy monster", blob: "Three-eyed blob", tiny: "Tiny big-ears" }, eyes: { big: "Big eyes", dots: "Dot eyes" }, hat: HATS };
  const CAR = { type: { roadster: "Roadster", van: "Camper van", dumper: "Dump truck" }, eyes: { big: "Big headlight eyes", dots: "Dot headlight eyes" }, hat: HATS };
  const CRITTER = { type: { sloth: "Sloth", boar: "Wild boar" }, eyes: { dots: "Dot eyes", big: "Big eyes" }, hat: HATS };
  const SETS = { toy: TOY, reef: REEF, monster: MONSTER, car: CAR, critter: CRITTER };
  const SET_NAME = { toy: "Toy", reef: "Reef", monster: "Monster", car: "Car", critter: "Critter" };
  // main, accent and trim colours each toy starts with
  const TOY_COL = { teddy: ["#b07a4a", "#f0d6b0", "#e95420"], soldier: ["#c8143f", "#1d1a20", "#f6c344"], duck: ["#ffd23f", "#ff8c1a", "#2f5fd0"],
    jack: ["#6f4bd8", "#f6c344", "#3ecf8e"], windup: ["#9fb4c8", "#e95420", "#f6c344"], ragdoll: ["#6f9bff", "#e8782a", "#ff6f9f"],
    top: ["#ff5a5a", "#f7f7f2", "#2f5fd0"], block: ["#3ecf8e", "#f7f7f2", "#e95420"],
    puffer: ["#5cc8b8", "#f4f1e6", "#f6c344"], seahorse: ["#c77dff", "#ffd35a", "#ff8fb1"], octopus: ["#7b6cf0", "#cfc8ff", "#ff6f9f"],
    shaggy: ["#ff9f43", "#3ecf8e", "#ffffff"], blob: ["#9b5de5", "#d9c6ff", "#f6c344"], tiny: ["#4fb3e8", "#ff9fc0", "#f6c344"],
    roadster: ["#2fb7a7", "#ffffff", "#f6c344"], van: ["#f6c344", "#ffffff", "#e95420"], dumper: ["#ff8c1a", "#59606a", "#f6c344"],
    sloth: ["#b59c7d", "#f1e6cf", "#3ecf8e"], boar: ["#8a6347", "#e8a998", "#e95420"] };
  const TOY_SKIN = "#f3d3b5";
  function cleanToy(s) {
    const kind = has(SETS, s.kind) ? s.kind : "toy", set = SETS[kind];
    const out = { kind, id: idOf(s, kind), name: String(s.name || SET_NAME[kind]).slice(0, 40), enabled: s.enabled !== false, archived: s.archived === true };
    for (const k of Object.keys(set)) out[k] = pick(set[k], s[k], k === "hat" ? "none" : Object.keys(set[k])[0]);
    const d = TOY_COL[out.type];
    out.c1 = colour(s.c1, d[0]);
    out.c2 = colour(s.c2, d[1]);
    out.hc = colour(s.hc, d[2]);
    out.c3 = "#2a2228";
    out.eye = "#1a1418";
    out.letter = (out.name.match(/[A-Za-z0-9]/) || ["A"])[0].toUpperCase();
    return out;
  }
  // Each toy: what sits behind the arms (back), the body, the head drawing (head) and what goes over the face (top),
  // where the face is (ex, ey, er, my, mw, mk), the head circle hats sit on (hy, hr), shoulders (L, R), arm look.
  const TOYS = {
    teddy: (s) => ({
      hy: 58, hr: 16, ex: [54, 66], ey: 55, er: 2.2, my: 66.5, mw: 3, mk: 4.6, L: [44, 88], R: [76, 88], ac: s.c1, hand: s.c1, aw: 7, shw: 22, hat: true,
      body: `<ellipse class="t1 ol" cx="49" cy="116" rx="8.5" ry="7"/><ellipse class="t1 ol" cx="71" cy="116" rx="8.5" ry="7"/>` +
        `<ellipse class="t2" cx="49" cy="118" rx="4.6" ry="3.8"/><ellipse class="t2" cx="71" cy="118" rx="4.6" ry="3.8"/>` +
        `<ellipse class="t1 ol" cx="60" cy="97" rx="18" ry="19"/><ellipse class="t2" cx="60" cy="100" rx="10.5" ry="11.5"/>` +
        `<path class="hcf ol" d="M60 77l-7.5-4.2v8.4ZM60 77l7.5-4.2v8.4Z"/><circle class="hcd" cx="60" cy="77" r="2.2"/>`,
      head: `<circle class="t1 ol" cx="47.5" cy="45.5" r="6.4"/><circle class="t1 ol" cx="72.5" cy="45.5" r="6.4"/><circle class="t2" cx="47.5" cy="45.5" r="3.3"/><circle class="t2" cx="72.5" cy="45.5" r="3.3"/>` +
        `<circle class="t1 ol" cx="60" cy="58" r="16"/><ellipse class="t2" cx="60" cy="64.5" rx="7.8" ry="5.8"/><ellipse class="tk" cx="60" cy="61.6" rx="2.7" ry="1.9"/>`,
    }),
    soldier: (s) => ({
      hy: 58, hr: 10, ex: [56.2, 63.8], ey: 58.5, er: 1.6, my: 63.4, mw: 2.6, mk: 3.6, L: [48.5, 74], R: [71.5, 74], ac: s.c1, hand: TOY_SKIN, aw: 5.2, shw: 16, hat: false,
      body: `<rect class="t2 ol" x="51" y="95" width="8" height="22"/><rect class="t2 ol" x="61" y="95" width="8" height="22"/>` +
        `<rect class="tk" x="49.5" y="115" width="10.5" height="8" rx="2"/><rect class="tk" x="60" y="115" width="10.5" height="8" rx="2"/>` +
        `<rect class="t1 ol" x="47" y="69" width="26" height="30" rx="4"/><path class="tstr" d="M49.5 71L70.5 92M70.5 71L49.5 92"/>` +
        `<rect class="twh ol" x="47" y="91" width="26" height="4"/><rect class="hcf" x="57.8" y="91.4" width="4.4" height="3.2" rx=".6"/>` +
        `<ellipse class="hcf ol" cx="47.5" cy="71" rx="5" ry="2.4"/><ellipse class="hcf ol" cx="72.5" cy="71" rx="5" ry="2.4"/>`,
      head: `<rect class="tsk" x="57" y="64" width="6" height="6"/><circle class="tsk ol" cx="60" cy="58" r="10"/>` +
        `<circle class="tch" cx="54.6" cy="61.4" r="1.8"/><circle class="tch" cx="65.4" cy="61.4" r="1.8"/>`,
      top: `<rect class="t2 ol" x="50.5" y="33" width="19" height="19" rx="2"/><rect class="hcf" x="50.5" y="47" width="19" height="3"/>` +
        `<path class="tk" d="M49 51.5h22v2.5h-22Z"/><circle class="hcf ol" cx="60" cy="40.5" r="2.4"/><ellipse class="twh ol" cx="60" cy="29" rx="2.6" ry="4.6"/>`,
    }),
    duck: (s) => ({
      hy: 70, hr: 16, ex: [54, 66], ey: 66, er: 2.4, my: 76.4, mw: 4.6, mk: 4.6, L: [37, 101], R: [83, 101], ac: s.c1, hand: s.c1, aw: 6.5, shw: 28, hat: true,
      back: `<path class="t1 ol" d="M80 99Q90 92 92 82Q96 92 92 104Z"/>`,
      body: `<ellipse class="t1 ol" cx="60" cy="104" rx="27" ry="18"/><path class="t1d" d="M46 106q14 9 28 0" fill="none"/>`,
      head: `<circle class="t1 ol" cx="60" cy="70" r="16"/><ellipse class="t2 ol" cx="60" cy="76.6" rx="9" ry="4.4"/>`,
    }),
    jack: (s) => ({
      hy: 57, hr: 12, ex: [55.5, 64.5], ey: 55.5, er: 1.8, my: 63.2, mw: 3.6, mk: 4.6, L: [50, 73], R: [70, 73], ac: s.c2, hand: "#ffffff", aw: 4, shw: 26, hat: false, chin: [64, 68],
      back: `<path class="t1d ol" d="M36 94L30 80H78L84 94Z"/>`,
      body: `<path class="tsp" d="M60 94l-6-2.5l12-3l-12-3l12-3l-12-3l12-3l-6-2.5"/>` +
        `<path class="t2 ol" d="M48 71l3 4l3-4l3 4l3-4l3 4l3-4l3 4l3-4v-3H48Z"/>` +
        `<rect class="t1 ol" x="36" y="94" width="48" height="29" rx="2"/><rect class="t1d" x="41" y="99" width="38" height="19" rx="1.5"/>` +
        `<path class="hcf" d="M60 101.5l6 7l-6 7l-6-7Z"/><path class="tks" d="M84 108h5v-7h3"/>`,
      head: `<circle class="tsk ol" cx="60" cy="57" r="12"/><circle class="tnr" cx="60" cy="59.6" r="2.5"/>`,
      top: `<path class="hcf ol" d="M48.6 53Q44 42 39 35.5Q50 38 60 45.5Q70 38 81 35.5Q76 42 71.4 53Q60 47 48.6 53Z"/>` +
        `<circle class="t2 ol" cx="39" cy="35.5" r="2.8"/><circle class="t2 ol" cx="81" cy="35.5" r="2.8"/>`,
    }),
    windup: (s) => ({
      hy: 62, hr: 13, ex: [55.4, 64.6], ey: 59.5, er: 2.2, my: 66, mw: 4, mk: 4, L: [42, 86], R: [78, 86], ac: "#59606a", hand: s.c2, aw: 3.4, shw: 22, hat: true,
      body: `<rect class="tk" x="45" y="115" width="12" height="8" rx="2"/><rect class="tk" x="63" y="115" width="12" height="8" rx="2"/>` +
        `<rect class="tk" x="55" y="73" width="10" height="8"/><rect class="t1 ol" x="42" y="80" width="36" height="37" rx="5"/>` +
        `<rect class="tpn" x="49" y="88" width="22" height="14" rx="2"/><circle class="hcf" cx="55" cy="95" r="2.6"/><circle class="t2" cx="65" cy="95" r="2.6"/>` +
        [[45.5, 83.5], [74.5, 83.5], [45.5, 113.5], [74.5, 113.5]].map(([x, y]) => `<circle class="trv" cx="${x}" cy="${y}" r="1.1"/>`).join("") +
        `<g class="tkey"><path class="tks" d="M78 98h7"/><path class="hcf ol" d="M85 98l5-6a3 3 0 0 1 3 3l-3 3l3 3a3 3 0 0 1-3 3Z"/></g>`,
      head: (s.hat === "none" ? `<path class="tks" d="M60 49V40.5"/><circle class="hcf ol" cx="60" cy="39" r="2.6"/>` : "") +
        `<rect class="t1 ol" x="47" y="49" width="26" height="25" rx="4"/><rect class="tfp" x="50" y="52.5" width="20" height="17.5" rx="3"/>`,
    }),
    ragdoll: (s) => ({
      hy: 60, hr: 13, ex: [55.2, 64.8], ey: 58.5, er: 2, my: 65.6, mw: 3.4, mk: 4.4, L: [53, 78], R: [67, 78], ac: TOY_SKIN, hand: TOY_SKIN, aw: 3.4, shw: 20, hat: true,
      body: `<rect class="hcf" x="51" y="102" width="6" height="16"/><rect class="hcf" x="63" y="102" width="6" height="16"/>` +
        `<path class="tstw" d="M51 106h6M51 111h6M51 116h6M63 106h6M63 111h6M63 116h6"/>` +
        `<ellipse class="tk" cx="53.6" cy="120.4" rx="5.2" ry="2.9"/><ellipse class="tk" cx="66.4" cy="120.4" rx="5.2" ry="2.9"/>` +
        `<path class="t1 ol" d="M53 73H67L80 106Q60 111 40 106Z"/><path class="twh ol" d="M53 73h14l-7 6Z"/>` +
        `<rect class="t2" x="66" y="94" width="6" height="6" transform="rotate(12 69 97)"/><path class="tstw2" d="M66.5 94.5l5 5" transform="rotate(12 69 97)"/>`,
      head: `<ellipse class="t2" cx="45.5" cy="66" rx="3.6" ry="7.5"/><ellipse class="t2" cx="74.5" cy="66" rx="3.6" ry="7.5"/>` +
        `<circle class="hcf" cx="46" cy="59.5" r="2.2"/><circle class="hcf" cx="74" cy="59.5" r="2.2"/>` +
        `<rect class="tsk" x="57" y="70" width="6" height="5"/><circle class="tsk ol" cx="60" cy="60" r="13"/>` +
        `<circle class="tch" cx="53.4" cy="63.6" r="2.3"/><circle class="tch" cx="66.6" cy="63.6" r="2.3"/>`,
      top: Array.from({ length: 9 }, (_, i) => { const a = Math.PI * (1.08 + i * 0.105); return `<circle class="t2 ol" cx="${f1(60 + 13.3 * Math.cos(a))}" cy="${f1(60 + 13.3 * Math.sin(a))}" r="3.6"/>`; }).join(""),
    }),
    top: (s) => ({
      hy: 70, hr: 12, ex: [53, 67], ey: 67, er: 2.4, my: 73.6, mw: 4.4, mk: 5, L: [31, 86], R: [89, 86], ac: "#2a2228", hand: s.c1, aw: 2.8, shw: 12, hat: false, chin: [66, 80],
      body: `<path class="tk" d="M51 106L60 123L69 106Z"/><rect class="t2 ol" x="56.5" y="44" width="7" height="14" rx="2.4"/>` +
        `<path class="t1 ol" d="M60 56Q86 58 90 82Q90 94 60 111Q30 94 30 82Q34 58 60 56Z"/>` +
        `<path class="t2" d="M30.6 83Q60 94 89.4 83L88.8 89Q60 100 31.2 89Z"/><path class="hcf" d="M33.6 93Q60 102 86.4 93L84 96.5Q60 105 36 96.5Z"/>` +
        `<ellipse class="t1l" cx="48" cy="66" rx="6" ry="3" transform="rotate(-25 48 66)"/>`,
      head: "",
    }),
    block: (s) => ({
      hy: 80, hr: 14, ex: [53, 67], ey: 86, er: 2.6, my: 93, mw: 4.6, mk: 5, L: [38, 99], R: [82, 99], ac: "#2a2228", hand: s.c2, aw: 2.8, shw: 26, hat: true, chin: [68, 100],
      body: `<ellipse class="tk" cx="50" cy="121" rx="6" ry="3"/><ellipse class="tk" cx="70" cy="121" rx="6" ry="3"/>` +
        `<path class="t1l ol" d="M38 74L48 66H92L82 74Z"/><path class="t1d ol" d="M82 74L92 66V112L82 120Z"/>` +
        `<rect class="t1 ol" x="38" y="74" width="44" height="46" rx="1.5"/><rect class="tbr" x="41.5" y="77.5" width="37" height="39" rx="2"/>` +
        `<text class="tlt" x="60" y="114.5" text-anchor="middle">${s.letter}</text>`,
      head: "",
    }),
    // reef: they float, so feet never touch the ground
    puffer: (s) => ({
      hy: 86, hr: 23, ex: [51.5, 68.5], ey: 80, er: 3, my: 92.5, mw: 4, mk: 4.4, L: [37.5, 90], R: [82.5, 90], ac: s.c1, hand: s.c2, aw: 4.6, shw: 15, hat: true,
      back: `<path class="hcf ol" d="M80 90L97 78Q93 90 97 102Z"/>`,
      body: Array.from({ length: 14 }, (_, i) => { const a = Math.PI * 2 * i / 14 + 0.2, b = 0.16; const p = (r, aa) => `${f1(60 + r * Math.cos(aa))} ${f1(86 + r * Math.sin(aa))}`; return `<path class="hcf" d="M${p(22, a - b)}L${p(29, a)}L${p(22, a + b)}Z"/>`; }).join("") +
        `<circle class="t1 ol" cx="60" cy="86" r="23"/><ellipse class="t2" cx="60" cy="98" rx="15" ry="9"/>` +
        [[46, 74, 1.6], [74, 72, 1.4], [42, 88, 1.3], [78, 87, 1.5], [60, 68, 1.2]].map(([x, y, r]) => `<circle class="t1d" cx="${x}" cy="${y}" r="${r}"/>`).join(""),
      head: "",
    }),
    seahorse: (s) => ({
      hy: 52, hr: 12.5, ex: [55, 65], ey: 50, er: 2.3, my: 58.4, mw: 3, mk: 3.8, L: [50, 76], R: [70, 76], ac: s.c1, hand: s.c2, aw: 3.4, shw: 10, hat: false, chin: [66, 64],
      back: `<path class="t2 ol" d="M50 72Q38 80 47 94Q49 84 52 78Z"/>`,
      body: `<path class="tst" d="M60 96Q57 113 68 114.5Q77 115 76 107.5Q75 101.5 69 103"/>` +
        `<ellipse class="t1 ol" cx="60" cy="82" rx="12" ry="17"/><path class="t1d" fill="none" d="M53 76q7 2 14 0M52.5 82q7.5 2 15 0M53 88q7 2 14 0"/>`,
      head: `<path class="hcf ol" d="M52 43l1.5-7l3.5 5l3-6l3 6l3.5-5l1.5 7Z"/><path class="t1 ol" d="M70 53.5h8a3 3 0 0 1 0 6h-8Z"/><circle class="t1 ol" cx="60" cy="52" r="12.5"/>`,
    }),
    octopus: (s) => ({
      hy: 72, hr: 22, ex: [52, 68], ey: 78, er: 2.8, my: 87.4, mw: 4, mk: 4.2, L: [40, 88], R: [80, 88], ac: s.c1, hand: s.c2, aw: 5, shw: 18, hat: true,
      body: [["M47 92", "Q38 104 44 112Q48 117 52 112"], ["M55 94", "Q51 108 55 116Q59 120 61 114"], ["M65 94", "Q69 108 65 116Q61 120 59 114"], ["M73 92", "Q82 104 76 112Q72 117 68 112"]]
        .map(([m, q]) => `<path class="tst" d="${m}${q}"/>`).join("") +
        `<path class="t1 ol" d="M38 80Q38 50 60 50Q82 50 82 80Q82 95 60 95Q38 95 38 80Z"/>` +
        [[49, 60, 2.2], [70, 58, 1.8], [75, 70, 1.6], [44, 72, 1.5]].map(([x, y, r]) => `<circle class="t2" cx="${x}" cy="${y}" r="${r}"/>`).join(""),
      head: "",
    }),
    // monsters
    shaggy: (s) => ({
      hy: 58, hr: 20, ex: [52, 68], ey: 57, er: 2.7, my: 69, mw: 6, mk: 5, L: [39, 80], R: [81, 80], ac: s.c1, hand: s.c1, aw: 6.5, shw: 22, hat: false,
      back: `<path class="t2 ol" d="M47 46Q38 40 37 27Q44 34 51 40Z"/><path class="t2 ol" d="M73 46Q82 40 83 27Q76 34 69 40Z"/>`,
      body: `<ellipse class="t1d" cx="49" cy="119" rx="8" ry="4.5"/><ellipse class="t1d" cx="71" cy="119" rx="8" ry="4.5"/>` +
        `<path class="hcf" d="M43 121l1.5-3l1.5 3ZM47.5 121l1.5-3l1.5 3ZM68.5 121l1.5-3l1.5 3ZM73 121l1.5-3l1.5 3Z"/>` +
        `<path class="t1 ol" d="${(() => { let d = ""; for (let i = 0; i < 56; i++) { const a = Math.PI * 2 * i / 56, c = Math.cos(a), sn = Math.sin(a); const k = i % 2 ? 1.07 : 1; const x = 60 + 22 * k * Math.sign(c) * Math.pow(Math.abs(c), 0.7), y = 79 + 38 * k * Math.sign(sn) * Math.pow(Math.abs(sn), 0.7); d += `${i ? "L" : "M"}${f1(x)} ${f1(y)}`; } return d + "Z"; })()}"/>` +
        `<ellipse class="t1l" cx="60" cy="95" rx="13" ry="16"/>`,
      head: "",
    }),
    blob: (s) => ({
      hy: 90, hr: 26, ex: [49, 60, 71], ey: 87, er: 2.7, my: 100, mw: 6, mk: 4.6, L: [35, 101], R: [85, 101], ac: s.c1, hand: s.c1, aw: 5.2, shw: 27, hat: true,
      body: `<path class="t1 ol" d="M34 116Q33 68 60 66Q87 68 86 116Q86 122 81 121Q78 117 76 121Q71 125 67 120Q63 117 60 121Q55 125 52 120Q48 117 45 121Q39 123 34 116Z"/>` +
        `<ellipse class="t1l" cx="49" cy="74" rx="6" ry="3" transform="rotate(-30 49 74)"/>` +
        (s.hat === "none" ? `<path class="tks2" d="M52 69Q49 60 45 54M68 69Q71 60 75 54"/><circle class="hcf ol" cx="45" cy="53" r="3"/><circle class="hcf ol" cx="75" cy="53" r="3"/>` : ""),
      head: "",
    }),
    tiny: (s) => ({
      hy: 96, hr: 17, ex: [53, 67], ey: 93, er: 3, my: 103.4, mw: 4, mk: 4, L: [43, 102], R: [77, 102], ac: s.c1, hand: s.c1, aw: 3.6, shw: 17, hat: true,
      back: `<path class="tks2" d="M74 110Q90 112 90 100"/><path class="t1 ol" d="M90 94l3.5 6h-7Z"/>`,
      body: `<ellipse class="t1d" cx="53" cy="119.5" rx="5" ry="4"/><ellipse class="t1d" cx="67" cy="119.5" rx="5" ry="4"/>`,
      head: `<path class="t1 ol" d="M46 88Q28 84 20 64Q40 66 52 80Z"/><path class="t2" d="M44 85Q31 81 26 69Q39 71 48 81Z"/>` +
        `<path class="t1 ol" d="M74 88Q92 84 100 64Q80 66 68 80Z"/><path class="t2" d="M76 85Q89 81 94 69Q81 71 72 81Z"/>` +
        (s.hat === "none" ? `<path class="hcf ol" d="M56.5 80.5L60 71L63.5 80.5Z"/>` : "") + `<circle class="t1 ol" cx="60" cy="97" r="17"/><ellipse class="t1l" cx="60" cy="106" rx="8" ry="5"/>`,
    }),
    // critters: original animals
    sloth: (s) => ({
      hy: 63, hr: 17, ex: [53, 67], ey: 64, er: 2.1, my: 73.6, mw: 4, mk: 4, L: [43, 90], R: [77, 90], ac: s.c1, hand: "#efe3cc", aw: 5, shw: 22, hat: true,
      body: `<ellipse class="t1d ol" cx="50" cy="120" rx="6.5" ry="3.6"/><ellipse class="t1d ol" cx="70" cy="120" rx="6.5" ry="3.6"/>` +
        `<path class="tclaw" d="M45 121.5q-1.5 2.5 1 3M48.5 122q-1 2.5 1.5 3M71.5 122q1 2.5-1.5 3M75 121.5q1.5 2.5-1 3"/>` +
        `<ellipse class="t1 ol" cx="60" cy="99" rx="21" ry="21"/><ellipse class="t2" cx="60" cy="102" rx="12" ry="14"/>` +
        `<path class="tfur" d="M43 92l3 2M42 101l3 1M77 92l-3 2M78 101l-3 1M47 112l2-2M73 112l-2-2"/>`,
      head: `<path class="t1 ol" d="M45 56l2-7l3 4l2-7l3 5l2-7l3 5l2-6l3 6l2-5l3 7l2-4l2 6Z"/>` +
        `<circle class="t1 ol" cx="60" cy="63" r="17"/><ellipse class="t2" cx="60" cy="66" rx="13.5" ry="11"/>` +
        `<ellipse class="tpatch" cx="52.6" cy="64.4" rx="5.4" ry="3.2" transform="rotate(-18 52.6 64.4)"/>` +
        `<ellipse class="tpatch" cx="67.4" cy="64.4" rx="5.4" ry="3.2" transform="rotate(18 67.4 64.4)"/>` +
        `<ellipse class="tk" cx="60" cy="69.6" rx="2.7" ry="1.8"/>`,
    }),
    boar: (s) => ({
      hy: 64, hr: 18, ex: [53.5, 66.5], ey: 60.5, er: 2.2, my: 79, mw: 4, mk: 3.4, L: [40, 90], R: [80, 90], ac: s.c1, hand: "#3a2a20", aw: 5.5, shw: 24, hat: true, chin: [66, 82],
      back: `<path class="t1d ol" d="M46 54L41 38L55 48Z"/><path class="t2" d="M46.5 50.5L44 42L51.5 47.5Z"/>` +
        `<path class="t1d ol" d="M74 54L79 38L65 48Z"/><path class="t2" d="M73.5 50.5L76 42L68.5 47.5Z"/>`,
      body: `<rect class="tk" x="47" y="114" width="9" height="9" rx="2"/><rect class="tk" x="64" y="114" width="9" height="9" rx="2"/>` +
        `<path class="tfur" d="M51.5 116v7M68.5 116v7"/>` +
        `<path class="ttail" d="M82 108q9 0 7-7q-1.5-4-5-1"/>` +
        `<ellipse class="t1 ol" cx="60" cy="99" rx="23" ry="20"/><ellipse class="t1l" cx="60" cy="103" rx="13" ry="12"/>` +
        `<path class="tfur" d="M42 95l3 1M41 103l3 0M78 95l-3 1M79 103l-3 0"/>`,
      head: `<path class="t1d ol" d="M47 52l2-8l3 5l2-9l3 7l3-9l3 9l3-7l2 9l3-5l2 8Z"/>` +
        `<circle class="t1 ol" cx="60" cy="64" r="18"/>` +
        `<path class="twh ol" d="M52.5 76.5Q48.5 76 49 71L51.3 72.6Q51.2 74.8 53.4 75Z"/><path class="twh ol" d="M67.5 76.5Q71.5 76 71 71L68.7 72.6Q68.8 74.8 66.6 75Z"/>` +
        `<ellipse class="t2 ol" cx="60" cy="71.5" rx="8.5" ry="5.6"/><ellipse class="tnos" cx="57" cy="71.5" rx="1.3" ry="1.9"/><ellipse class="tnos" cx="63" cy="71.5" rx="1.3" ry="1.9"/>`,
    }),
    // cars: seen from the front, the headlights are the eyes, no arms
    roadster: (s) => ({
      hy: 80, hr: 15, ex: [41, 79], ey: 97, er: 3.4, my: 104, mw: 6, mk: 3.6, shw: 34, hat: true, noArms: true,
      body: `<rect class="tk" x="31" y="108" width="13" height="15" rx="3"/><rect class="tk" x="76" y="108" width="13" height="15" rx="3"/>` +
        `<path class="t1 ol" d="M42 87L49 71H71L78 87Z"/><path class="twin" d="M46 86L51.5 74H68.5L74 86Z"/>` +
        `<ellipse class="t1d ol" cx="40" cy="83" rx="3.6" ry="2.4"/><ellipse class="t1d ol" cx="80" cy="83" rx="3.6" ry="2.4"/>` +
        `<path class="t1 ol" d="M29 110V97Q29 88 38 86H82Q91 88 91 97V110Q91 114 87 114H33Q29 114 29 110Z"/>` +
        `<rect class="t2" x="56.5" y="86" width="7" height="28"/>` +
        `<circle class="tlamp" cx="41" cy="97" r="7"/><circle class="tlamp" cx="79" cy="97" r="7"/>` +
        `<rect class="tbm ol" x="31" y="109" width="58" height="5" rx="2.5"/><rect class="hcf" x="53" y="110" width="14" height="3" rx="1"/>`,
      head: "",
    }),
    van: (s) => ({
      hy: 62, hr: 22, ex: [42, 78], ey: 99, er: 3.4, my: 106, mw: 6, mk: 3.6, shw: 33, hat: false, noArms: true,
      body: `<rect class="tk" x="32" y="110" width="13" height="13" rx="3"/><rect class="tk" x="75" y="110" width="13" height="13" rx="3"/>` +
        `<rect class="hcs2" x="40" y="44" width="40" height="6" rx="1.5"/><path class="tks" d="M44 50v4M60 50v4M76 50v4"/>` +
        `<rect class="t1 ol" x="31" y="53" width="58" height="62" rx="9"/><path class="t2" d="M31 62Q31 53 40 53H80Q89 53 89 62V71H31Z"/>` +
        `<rect class="twin" x="36" y="72" width="48" height="16" rx="3"/><path class="tks" d="M60 72v16"/>` +
        `<circle class="tlamp" cx="42" cy="99" r="7"/><circle class="tlamp" cx="78" cy="99" r="7"/>` +
        `<rect class="tbm ol" x="32" y="110" width="56" height="5" rx="2.5"/>`,
      head: "",
    }),
    dumper: (s) => ({
      hy: 80, hr: 16, ex: [42, 78], ey: 96, er: 3.4, my: 103.6, mw: 5.4, mk: 3.6, shw: 36, hat: false, noArms: true,
      back: `<path class="t2 ol" d="M28 70L34 50H86L92 70Z"/><path class="t1d" fill="none" d="M40 56h40M38 62h44"/>`,
      body: `<rect class="tk" x="26" y="104" width="17" height="20" rx="4"/><rect class="tk" x="77" y="104" width="17" height="20" rx="4"/>` +
        `<path class="tks" d="M29 110h11M29 116h11M80 110h11M80 116h11"/>` +
        `<rect class="t1 ol" x="38" y="66" width="44" height="22" rx="4"/><rect class="twin" x="42" y="70" width="36" height="14" rx="2"/>` +
        `<rect class="hcf ol" x="54" y="62" width="12" height="4" rx="1.5"/>` +
        `<rect class="t1 ol" x="30" y="86" width="60" height="24" rx="5"/>` +
        `<circle class="tlamp" cx="42" cy="96" r="7"/><circle class="tlamp" cx="78" cy="96" r="7"/>` +
        `<rect class="tbm ol" x="30" y="107" width="60" height="5" rx="2.5"/>`,
      head: "",
    }),
  };
  function toySvg(s) {
    const P = TOYS[s.type](s);
    const { hy, hr, L, R: Rt } = P;
    const hs = f1((P.aw || 3) * 0.55 + 1.1);
    const limb = (cls, [x, y], cx2, cy2, ex2, ey2, origin) => `<g class="pa ${cls}"${origin ? ` style="transform-origin:${f1(x)}px ${f1(y)}px"` : ""}><path class="ta" d="M${f1(x)} ${f1(y)}Q${f1(cx2)} ${f1(cy2)} ${f1(ex2)} ${f1(ey2)}"/><circle class="taf" cx="${f1(ex2)}" cy="${f1(ey2)}" r="${hs}"/></g>`;
    const chin = P.chin || [60 + hr * 0.45, hy + hr * 0.92];
    const down = P.noArms ? "" : limb("dn l", L, L[0] - 4, L[1] + 7, L[0] - 5, L[1] + 16) + limb("dn r", Rt, Rt[0] + 4, Rt[1] + 7, Rt[0] + 5, Rt[1] + 16) +
      limb("ty l", L, L[0] - 4, L[1] + 12, 52, 116) + limb("ty r", Rt, Rt[0] + 4, Rt[1] + 12, 68, 116);
    const late = P.noArms ? "" : limb("rs r", Rt, Rt[0] + 9, Rt[1] - 2, Rt[0] + 11, Rt[1] - 17, true) + limb("ch r", Rt, Rt[0] + 7, Rt[1] + 10, chin[0], chin[1]) +
      limb("up l", L, L[0] - 7, L[1] - 6, L[0] - 9, L[1] - 19) + limb("up r", Rt, Rt[0] + 7, Rt[1] - 6, Rt[0] + 9, Rt[1] - 19);
    const { ex, ey, er } = P;
    let eyes;
    if (s.eyes === "big") eyes = ex.map((x) => `<circle class="scw" cx="${x}" cy="${ey}" r="${f1(er * 1.6)}"/><circle class="pup" cx="${f1(x + er * 0.2)}" cy="${f1(ey + er * 0.25)}" r="${f1(er * 0.8)}"/>`).join("");
    else if (s.eyes === "dots") eyes = ex.map((x) => `<circle class="ey" cx="${x}" cy="${ey}" r="${f1(er * 0.85)}"/>`).join("");
    else eyes = ex.map((x) => `<circle class="tbt" cx="${x}" cy="${ey}" r="${f1(er * 1.2)}"/><circle class="tbh" cx="${f1(x - er * 0.35)}" cy="${f1(ey - er * 0.35)}" r="${f1(er * 0.32)}"/>`).join("");
    const face = `<g class="eo"><g class="pu">${eyes}</g></g>` + closedEyes(ex, ey, er * 1.2) + mouthSet(P.my, P.mw, P.mk * 2, "smile");
    const lap = '<g class="lap"><rect class="lapb" x="40" y="120" width="40" height="4" rx="2"/><path class="lapl" d="M44 121L45.5 107H74.5L76 121Z"/><circle class="glow" cx="60" cy="114" r="3.2"/><circle class="lapdot" cx="60" cy="114" r="1.8"/></g>';
    const style = P.noArms ? "" : `--ac:${P.ac};--hand:${P.hand};--aw:${P.aw}`;
    return `<svg class="robot person toy fam-${s.kind}${s.kind === "reef" ? " sea" : ""} ty-${s.type}" viewBox="0 0 120 130" aria-hidden="true" style="${style}">` +
      `<ellipse class="shd" cx="60" cy="124.5" rx="${P.shw}" ry="3.4"/><circle class="pulse" cx="60" cy="70" r="54"/>` +
      `<g class="bod">` + (P.back || "") + down + P.body +
      `<g class="hd" style="transform-origin:60px ${f1(hy + hr)}px">` + P.head + face + (P.top || "") + (P.hat ? hatSvg(s.hat, hy, hr) : "") + `</g>` +
      (P.noArms ? "" : lap) + late + STATUS + TDOTS + STEAM + BROOM + `</g>` + ZZZ + CONFETTI + `</svg>`;
  }
  const TOY_NAMES = { teddy: ["Bramble", "Cocoa", "Biscuit"], soldier: ["Tin", "Brass", "Major"], duck: ["Squeak", "Puddle", "Quack"], jack: ["Boing", "Jolly", "Pop"],
    windup: ["Clockwork", "Tick", "Gearbox"], ragdoll: ["Patches", "Button", "Yarn"], top: ["Whirl", "Twirl", "Spin"], block: ["Abby", "Cubby", "Bricks"],
    puffer: ["Puff", "Prickles", "Bubble"], seahorse: ["Coral", "Curly", "Pippa"], octopus: ["Squish", "Ink", "Tangle"],
    shaggy: ["Grumble", "Shag", "Rumpus"], blob: ["Gloop", "Wobble", "Ooze"], tiny: ["Nib", "Squeaker", "Pip"],
    sloth: ["Mossy", "Drowsy", "Hazel"], boar: ["Bristle", "Truffle", "Acorn"],
    roadster: ["Zippy", "Dart", "Swish"], van: ["Bumble", "Rover", "Sunny"], dumper: ["Boulder", "Rubble", "Digby"] };
  function randomToy(taken, kind) {
    const used = new Set(taken || []);
    kind = has(SETS, kind) ? kind : "toy";
    const set = SETS[kind];
    const type = rnd(Object.keys(set.type));
    const name = TOY_NAMES[type].find((n) => !used.has(n)) || rnd(TOY_NAMES[type]);
    const keep = Math.random() < 0.5, d = TOY_COL[type];
    return cleanToy({ kind, id: name.toLowerCase() + "-" + Math.random().toString(36).slice(2, 6), name, type, eyes: rnd(Object.keys(set.eyes)),
      hat: TOYS[type]({ hat: "none" }).hat && Math.random() < 0.35 ? rnd(Object.keys(HATS).slice(1)) : "none",
      c1: keep ? d[0] : rnd(BRIGHT), c2: d[1], hc: keep ? d[2] : rnd(BRIGHT), enabled: true });
  }

  // ---------- image characters: one picture per pose, made in any drawing or AI image tool ----------
  // imgs: { slot: { id, ext } }. On the page an image is an uploaded asset ("/_blob/" + id); the desktop app
  // keeps the same files as ~/.claude/pets/images/<id>.<ext> and passes that folder as "base".
  const IMG_SLOTS = { idle: "Ready", thinking: "Thinking", working: "Working", needs: "Needs you", done: "Done", sleep: "Dozing", compacting: "Tidying memory", stale: "No change for a while" };
  // which picture each state uses when its own is missing
  const IMG_FALLBACK = { idle: ["idle"], thinking: ["thinking", "working", "idle"], working: ["working", "idle"], needs: ["needs", "idle"],
    done: ["done", "idle"], sleep: ["sleep", "done", "idle"], stale: ["stale", "working", "idle"], compacting: ["compacting", "working", "idle"] };
  const IMG_EXT = /^(png|jpg|webp|gif)$/;
  function cleanImage(s) {
    const imgs = {};
    for (const k of Object.keys(IMG_SLOTS)) {
      const v = s.imgs && s.imgs[k];
      if (v && /^[\w.:-]{1,160}$/.test(String(v.id)) && IMG_EXT.test(String(v.ext))) imgs[k] = { id: String(v.id), ext: String(v.ext) };
    }
    const base = typeof s.base === "string" && /^file:\/\/\/[^"'<>\s]*\/$/.test(s.base) ? s.base : "/_blob/";
    return {
      kind: "image",
      id: String(s.id || "image").replace(/[^\w.-]/g, "").slice(0, 60) || "image",
      name: String(s.name || "Character").slice(0, 40),
      enabled: s.enabled !== false,
      archived: s.archived === true,
      size: num(s.size, [60, 140, 100]),
      c1: colour(s.c1, "#6f9bff"), c2: colour(s.c2, "#e8e4dc"), eye: colour(s.eye, "#ffd35a"),
      imgs,
      base,
    };
  }
  const imageUrl = (s, v) => (s.base === "/_blob/" ? "/_blob/" + v.id : s.base + v.id + "." + v.ext);
  function imageSvg(s) {
    const k = s.size / 100;
    const w = f1(110 * k), h = f1(122 * k);
    // each picture lists the states it stands for, so CSS shows exactly one
    const users = {};
    for (const [state, order] of Object.entries(IMG_FALLBACK)) {
      const slot = order.find((o) => s.imgs[o]);
      if (slot) (users[slot] ||= []).push(state);
    }
    const pics = Object.entries(users).map(([slot, states]) =>
      `<image class="im ${states.map((x) => "s-" + x).join(" ")}" href="${imageUrl(s, s.imgs[slot])}" x="${f1(60 - w / 2)}" y="${f1(124 - h)}" width="${w}" height="${h}" preserveAspectRatio="xMidYMax meet"/>`).join("");
    const empty = Object.keys(users).length ? "" : '<rect class="imnone" x="22" y="30" width="76" height="90" rx="14"/><text class="imnonet" x="60" y="80" text-anchor="middle">No pictures yet</text>';
    return `<svg class="robot imgc" viewBox="0 0 120 130" aria-hidden="true">` +
      `<ellipse class="shd" cx="60" cy="125" rx="${f1(30 * k)}" ry="4"/><circle class="pulse" cx="60" cy="70" r="54"/>` +
      `<g class="bod">${pics}${empty}${STEAM}${BROOM}</g>` +
      `<g class="pres"><circle class="glow" cx="106" cy="16" r="7"/><circle class="bulb" cx="106" cy="16" r="4.2"/></g>` + ZZZ + CONFETTI + `</svg>`;
  }

  function svg(spec) {
    const s = clean(spec);
    if (s.kind === "image") return imageSvg(s);
    if (s.kind === "person") return personSvg(s);
    if (s.kind === "stick") return stickSvg(s);
    if (s.kind === "ball") return ballSvg(s);
    if (has(SETS, s.kind)) return toySvg(s);
    cur = s;
    const id = `rb${(++uid).toString(36)}${Math.random().toString(36).slice(2, 5)}`;
    const b = BODY[s.body];
    const e = EYES[s.eyes];
    const kw = s.bw / 100, kh = s.bh / 100, hs = s.hs / 100, es = s.es / 100, ka = s.ant / 100;
    // Proportions: the body grows from where it stands; arms and head move with its sides and top.
    const bodyT = `translate(60 102) scale(${kw} ${kh}) translate(-60 -102)`;
    const armDx = f1(30 * (kw - 1)), armDy = f1(28 * (1 - kh));
    const headDy = f1((102 - b.neck) * (1 - kh));
    const headT = `translate(0 ${headDy}) translate(60 ${b.neck}) scale(${hs}) translate(-60 ${-b.neck})`;
    const cx = e.pts.reduce((a, p) => a + p[0], 0) / e.pts.length, cy = e.pts[0][1];
    const eyeT = `translate(${cx} ${cy}) scale(${es}) translate(${-cx} ${-cy})`;
    const [sx, sy, bx0, by0] = e.beacon;
    const bx = f1(sx + (bx0 - sx) * ka), by = f1(sy + (by0 - sy) * ka);
    const moveT = s.move === "treads" ? `translate(60 0) scale(${kw} 1) translate(-60 0)` : s.move === "legs" ? "" : "";
    const legs = s.move === "legs" ? MOVE.legs.replace(/x="42"/, `x="${f1(42 - 12 * (kw - 1))}"`).replace(/x="69"/, `x="${f1(69 + 12 * (kw - 1))}"`)
      .replace(/cx="46"/, `cx="${f1(46 - 12 * (kw - 1))}"`).replace(/cx="74"/, `cx="${f1(74 + 12 * (kw - 1))}"`) : null;
    const eyesSvg = e.eyes(e.pts).replace("@LIDS@", lids(s.lids, e, `${id}e`));
    const out = `<svg class="robot" viewBox="0 0 120 130" aria-hidden="true">` +
      `<defs><clipPath id="${id}b">${b.shape}</clipPath><clipPath id="${id}e">${eyeClip(e)}</clipPath></defs>` +
      `<ellipse class="shd" cx="60" cy="125" rx="${f1((s.move === "hover" ? 20 : 32) * (s.move === "treads" ? kw : 1))}" ry="4.5"/>` +
      `<ellipse class="ao" cx="60" cy="124" rx="${s.move === "hover" ? 10 : 18}" ry="2.6"/>` +
      `<circle class="pulse" cx="60" cy="70" r="54"/>` +
      `<g class="bod"><g class="flt">` +
      `<g transform="${moveT}">${legs || MOVE[s.move]}</g>` +
      ARMS[s.arms](`translate(${-armDx} ${armDy})`, `translate(${armDx} ${armDy})`) +
      `<g transform="${bodyT}">` + (b.behind || "") + shaded(b.shape) + b.extra +
      `<g clip-path="url(#${id}b)">${markings(s, b)}${weathering(s, b)}<ellipse class="ao" cx="60" cy="${b.box[1] + 1}" rx="18" ry="4"/></g>` +
      rivets(s, b) + `</g>` +
      `<g transform="${headT}">` + e.shell() + `<g transform="${eyeT}">${eyesSvg}</g>` +
      ACC[s.acc](HEAD_TOP[s.eyes]) + // under the beacon, so a hat never hides the state light
      `<path class="stem" d="M${sx} ${sy}L${bx} ${by}"/><circle class="glow" cx="${bx}" cy="${by}" r="8"/><circle class="bulb" cx="${bx}" cy="${by}" r="4.5"/><circle class="bulbh" cx="${f1(bx - 1.4)}" cy="${f1(by - 1.5)}" r="1.3"/>` +
      `</g>` +
      GEAR + STEAM + BROOM + `</g></g>` + ZZZ + CONFETTI + `</svg>`;
    cur = null;
    return out;
  }

  const CSS = `
.rbh{--c1:#d9a33a;--c2:#3a3440;--c3:#2f2a33;--eye:#7fe7ff}
.rb{--light:#c9bfc6}
.rb.tired .robot{filter:saturate(.5) brightness(.93)}.rb.idle{--light:#c9bfc6}.rb.compacting{--light:#b28cff}.rb.sleep{--light:#7d6f86}.rb.wince{--light:#ff3d3d}.rb.cheer{--light:#3ecf8e}.rb.thinking{--light:#6f9bff}.rb.working{--light:#f6c344}.rb.needs{--light:#ff3d6e}.rb.done{--light:#3ecf8e}.rb.stale{--light:#ff9f43}
.robot{overflow:visible;display:block}
.robot .c1f{fill:var(--c1)}.robot .c2{fill:var(--c2)}.robot .ey{fill:var(--eye)}
.robot .dk{fill:var(--c3)}.robot .hub{fill:color-mix(in srgb,var(--c3) 72%,#fff)}.robot .tr{fill:color-mix(in srgb,var(--c3) 86%,#fff)}.robot .tl{stroke:color-mix(in srgb,var(--c3) 55%,#000);stroke-width:3}
.robot .tyre{fill:#1a161c}.robot .jt{fill:color-mix(in srgb,var(--c3) 60%,#fff)}
.robot .edge{stroke:#120a10;stroke-opacity:.38;stroke-width:1}
.robot .pn{fill:color-mix(in srgb,var(--c1) 70%,#1a1016)}.robot .lid{fill:color-mix(in srgb,var(--c1) 70%,#fff)}
.robot .vz,.robot .ring{fill:#17111b}.robot .pp{fill:#120c14}.robot .gl{fill:#fff}
.robot .vent{stroke:#1a1016;stroke-opacity:.35;stroke-width:2.5;fill:none;stroke-linecap:round}
.robot .orb{fill:none;stroke:var(--c2);stroke-width:3.2;stroke-linecap:round}.robot .orb.back{opacity:.55}
.robot .hl{stroke:#fff;stroke-opacity:.45;stroke-width:2.5;fill:none;stroke-linecap:round}.robot .hl.soft{stroke-opacity:.22;stroke-width:2}
.robot .glass{stroke:#fff;stroke-opacity:.3;stroke-width:2;stroke-linecap:round;fill:none}
.robot .lidc{fill:color-mix(in srgb,var(--c1) 88%,#fff);stroke:#120a10;stroke-width:1.1}
.robot .scr{stroke:#fff;stroke-opacity:.5;stroke-width:.6;stroke-linecap:round;fill:none}.robot .scr2{stroke:#000;stroke-opacity:.28;stroke-width:.6;fill:none}
.robot .drip{stroke:#7a3412;stroke-opacity:.5;stroke-width:1.5;stroke-linecap:round;fill:none}
.robot .chip{fill:#ddd6cf;opacity:.6}
.robot .stencil{font:700 7.5px/1 "DejaVu Sans Mono","Ubuntu Mono",monospace;letter-spacing:.6px;fill:var(--c3);opacity:.78}
.robot .rv{fill:color-mix(in srgb,var(--c3) 65%,#999)}.robot .rvh{fill:#fff;opacity:.6}
.robot .ao{fill:#000;opacity:.3}
.robot .as{stroke:var(--c3);stroke-width:5;fill:none;stroke-linecap:round;stroke-linejoin:round}
.robot .clw{stroke:var(--c2);stroke-width:3.5;fill:none;stroke-linecap:round}
.robot .stem{stroke:var(--c3);stroke-width:2.5;stroke-linecap:round}.robot .bulbh{fill:#fff;opacity:.8}
.robot .bulb{fill:var(--light);stroke:#fff;stroke-width:1.4;transition:fill .3s}.robot .glow{fill:var(--light);opacity:.35}
.robot .eh,.robot .ef,.robot .mo{stroke:var(--eye);stroke-width:3;fill:none;stroke-linecap:round}
.robot .thr{fill:var(--eye);opacity:.45}.robot .thr2{fill:#fff;opacity:.75}
.robot .rust{fill:#6b3410;opacity:.4}.robot .rust path{stroke:#4a230b;stroke-width:1.5;fill:none}
.robot .shd{fill:#0d0009;opacity:.3}
.robot .pulse{fill:none;stroke:#ff3d6e;stroke-width:3;opacity:0}
.robot .gear{fill:#fff;stroke:#2c001e;stroke-width:2.2;stroke-linejoin:round}
.robot .steam{fill:#e4dee7;opacity:.85}
.robot .hat{fill:#f6c344;stroke:#a87a12;stroke-width:1.2}.robot .hatl{stroke:#a87a12;stroke-width:1.6;fill:none;stroke-linecap:round}
.robot .reel{fill:#3a3440;stroke:#17111b;stroke-width:1.5}.robot .reelh{fill:#d8d2dc}.robot .film{stroke:#17111b;stroke-width:4;fill:none;stroke-linecap:round}
.robot .capc{fill:var(--c2);stroke:#1d1820;stroke-width:1}.robot .band{stroke:#2f2a33;stroke-width:4;fill:none;stroke-linecap:round}.robot .cup{fill:var(--c2);stroke:#1d1820;stroke-width:1.2}
.robot .bow{fill:#ff6f9f;stroke:#b0275a;stroke-width:1.1;stroke-linejoin:round}
.robot .stemf{stroke:#3c8a4c;stroke-width:2;fill:none}.robot .petal{fill:#fff3a8;stroke:#d8b93c;stroke-width:.8}.robot .pistil{fill:#e95420}
.robot .zzz{fill:#fff;font:700 11px/1 sans-serif;opacity:0}
.robot .bstick{stroke:#8a5a2b;stroke-width:3.5;stroke-linecap:round}.robot .bhead{fill:#e3b44b;stroke:#8a6a1b;stroke-width:1.2}.robot .bline{stroke:#8a6a1b;stroke-width:1}
.robot .eh,.robot .ef,.robot .gear,.robot .steam,.robot .broom,.robot .confetti{display:none}
.rb.sleep .robot .eo,.rb.wince .robot .eo{display:none}
.rb.sleep .robot .ef,.rb.wince .robot .ef,.rb.cheer .robot .eh{display:inline}
.rb.cheer .robot .eo{display:none}
.rb.compacting .robot .broom,.rb.cheer .robot .confetti{display:inline}
.rb.sleep .robot .zzz{opacity:.85}
.rb.done .robot .eo,.rb.stale .robot .eo{display:none}
.rb.done .robot .eh,.rb.stale .robot .ef,.rb.working .robot .gear,.rb.stale .robot .steam{display:inline}
.robot .bod,.robot .flt,.robot .arm{transform-box:fill-box;transform-origin:50% 100%}
.robot .armL{transform-origin:90% 10%}.robot .armR{transform-origin:10% 10%}
.robot .eo,.robot .pulse,.robot .gear{transform-box:fill-box;transform-origin:center}
.robot .broom{transform-box:fill-box;transform-origin:20% 0%}.robot .zzz text,.robot .confetti rect{transform-box:fill-box;transform-origin:center}
.robot .pu{transition:transform .3s}
.rb.thinking .robot .pu{transform:translate(1.5px,-2.5px)}
.rb.working .robot .pu{transform:translate(0,1.5px)}
.rb.needs .robot .eo{transform:scale(1.15)}
@media (prefers-reduced-motion:no-preference){
.rbh.hover .robot .flt{animation:rb-float 2.6s ease-in-out infinite}
.rbh.hover .robot .thr{animation:rb-flicker .25s steps(2) infinite}
.rb.idle .robot .bod{animation:rb-breathe 3.4s ease-in-out infinite}
.rb.idle .robot .eo{animation:rb-blink 5s infinite}
.rb.thinking .robot .bod{animation:rb-sway 1.8s ease-in-out infinite}
.rb.working .robot .bod{animation:rb-hop .45s ease-in-out infinite}
.rb.working .robot .gear{animation:rb-spin 1.2s linear infinite}
.rb.working .robot .armL{animation:rb-work .45s ease-in-out infinite alternate}
.rb.needs .robot .bod{animation:rb-jump .8s ease-in-out infinite}
.rb.needs .robot .armR{animation:rb-wave .35s ease-in-out infinite alternate}
.rb.needs .robot .pulse{animation:rb-ring 1.2s ease-out infinite}
.rb.needs .robot .glow,.rb.working .robot .glow{animation:rb-glow .6s ease-in-out infinite alternate}
.rb.done .robot .bod{animation:rb-breathe 4.5s ease-in-out infinite}
.rb.stale .robot .bod{animation:rb-droop 3s ease-in-out infinite}
.rb.stale .robot .steam{animation:rb-steam 2.4s ease-in-out infinite}
.rb.poke .robot .bod{animation:rb-poke .4s ease-out}
.rb.enter .robot{animation:rb-pop .45s cubic-bezier(.3,1.6,.5,1)}
.rb.compacting .robot .bod{animation:rb-sway 1.4s ease-in-out infinite}
.rb.compacting .robot .broom{animation:rb-sweep .7s ease-in-out infinite alternate}
.rb.sleep .robot .bod{animation:rb-breathe 6s ease-in-out infinite}
.rb.sleep .robot .zzz text{animation:rb-zzz 3.6s ease-in-out infinite}
.rb.sleep .robot .zzz text:nth-child(2){animation-delay:1.2s}.rb.sleep .robot .zzz text:nth-child(3){animation-delay:2.4s}
.rb.cheer .robot .bod{animation:rb-jump .55s ease-in-out 4}
.rb.cheer .robot .confetti rect{animation:rb-confetti 1.6s ease-in calc(var(--i) * .08s) 2}
.rb.wince .robot .bod{animation:rb-wince .5s ease-in-out 3}
.rb.dizzy .robot .pu{animation:rb-dizzy .55s linear infinite}
.rb.dizzy .robot .bod{animation:rb-sway 1.1s ease-in-out infinite}
.rb.tired.idle .robot .bod,.rb.tired.done .robot .bod{animation:rb-droop 4s ease-in-out infinite}
}
.rb.sleep .robot .zzz text:nth-child(n){opacity:1}
@keyframes rb-pop{from{transform:scale(.2);opacity:0}}
@keyframes rb-float{50%{transform:translateY(-5px)}}
@keyframes rb-flicker{50%{opacity:.25}}
@keyframes rb-breathe{50%{transform:scale(1.02,.98)}}
@keyframes rb-blink{0%,94%,100%{transform:scaleY(1)}97%{transform:scaleY(.1)}}
@keyframes rb-sway{25%{transform:rotate(-3deg)}75%{transform:rotate(3deg)}}
@keyframes rb-hop{50%{transform:translateY(-4px)}}
@keyframes rb-work{to{transform:rotate(25deg)}}
@keyframes rb-jump{0%,100%{transform:translateY(0) scale(1.04,.96)}45%{transform:translateY(-18px) scale(.98,1.02)}}
@keyframes rb-wave{to{transform:rotate(-55deg)}}
@keyframes rb-spin{to{transform:rotate(360deg)}}
@keyframes rb-ring{0%{opacity:.8;transform:scale(.6)}100%{opacity:0;transform:scale(1.3)}}
@keyframes rb-glow{to{opacity:.75}}
@keyframes rb-droop{50%{transform:scale(1.01,.96) rotate(-2deg)}}
@keyframes rb-steam{0%{opacity:0;transform:translateY(6px)}40%{opacity:.85}100%{opacity:0;transform:translateY(-6px)}}
@keyframes rb-sweep{from{transform:rotate(-14deg)}to{transform:rotate(12deg)}}
@keyframes rb-zzz{0%{opacity:0;transform:translate(0,6px) scale(.6)}30%{opacity:1}100%{opacity:0;transform:translate(6px,-8px) scale(1.1)}}
@keyframes rb-confetti{0%{opacity:1;transform:translateY(0) rotate(0)}100%{opacity:0;transform:translateY(120px) rotate(300deg)}}
@keyframes rb-wince{0%,100%{transform:translateX(0)}25%{transform:translateX(-3px) scale(.97,1.02)}75%{transform:translateX(3px) scale(.97,1.02)}}
@keyframes rb-dizzy{0%{transform:translate(1.6px,0)}25%{transform:translate(0,1.6px)}50%{transform:translate(-1.6px,0)}75%{transform:translate(0,-1.6px)}100%{transform:translate(1.6px,0)}}
@keyframes rb-poke{30%{transform:translateY(-12px) scale(.96,1.05)}60%{transform:translateY(0) scale(1.05,.95)}}
.robot.person .sk{fill:var(--skin)}.robot.person .skd{fill:color-mix(in srgb,var(--skin) 70%,#4a1e10)}.robot.person .ear{fill:color-mix(in srgb,var(--skin) 90%,#4a1e10)}
.robot.person .hr{fill:var(--hair)}.robot.person .hrs{stroke:var(--hair2);stroke-width:1.1;fill:none;stroke-linecap:round;opacity:.7}
.robot.person .curl{fill:var(--hair);stroke:color-mix(in srgb,var(--hair) 60%,#000);stroke-width:.7}.robot.person .curl2{fill:var(--hair2)}
.robot.person .fade{opacity:.5}.robot.person .buzz{opacity:.82}
.robot.person .ol{stroke:#2a1410;stroke-opacity:.42;stroke-width:1}
.robot.person .st1{stop-color:var(--c1)}.robot.person .st2{stop-color:var(--c2)}.robot.person .t1{fill:var(--c1)}.robot.person .t2{fill:var(--c2)}
.robot.person .rib{stroke:color-mix(in srgb,var(--c1) 82%,#fff);stroke-width:3;fill:none;stroke-linecap:round}
.robot.person .hrim{stroke:color-mix(in srgb,var(--c1) 75%,#000);stroke-width:3.4;fill:none;stroke-linecap:round}
.robot.person .seam{stroke:color-mix(in srgb,var(--c1) 65%,#000);stroke-width:1.1;fill:none;stroke-linecap:round}
.robot.person .str{stroke:color-mix(in srgb,var(--c1) 70%,#fff);stroke-width:1.3;fill:none;stroke-linecap:round}
.robot.person .prt{stroke:var(--pc);stroke-width:1.5;fill:none;stroke-linecap:round;stroke-linejoin:round}
.robot.person .lbl{fill:var(--c1);opacity:.85}.robot.person .pcf{fill:var(--pc)}.robot.person .t3{fill:var(--c3)}
.robot.person .t3s{stroke:color-mix(in srgb,var(--c3) 65%,#fff);stroke-width:1.3;fill:none;stroke-linecap:round}
.robot.person .t1d{fill:color-mix(in srgb,var(--c1) 78%,#000)}.robot.person .quilt{stroke:color-mix(in srgb,var(--c1) 55%,#000);stroke-width:1.2;fill:none}.robot.person .qhl{stroke:#fff;stroke-opacity:.13;stroke-width:3;fill:none}
.robot.person .slv{stroke:var(--sleeve);stroke-width:11;fill:none;stroke-linecap:round;stroke-linejoin:round}
.robot.person .slo{stroke:#2a1410;stroke-opacity:.45;stroke-width:12.8;fill:none;stroke-linecap:round;stroke-linejoin:round}
.robot.person .brow{stroke:var(--hair);fill:none;stroke-linecap:round}
.robot.person .nose{stroke:color-mix(in srgb,var(--skin) 55%,#3a140a);stroke-width:1.2;fill:none;stroke-linecap:round}
.robot.person .lip{stroke:#6a2a22;stroke-width:1.5;fill:none;stroke-linecap:round}
.robot.person .mouth{fill:#5a1c1c}.robot.person .teeth{fill:#fff}
.robot.person .blush{fill:#e0685a;opacity:.16}
.robot.person .fu{fill:var(--skin)}.robot.person .mk{fill:var(--hair)}.robot.person .mz{fill:var(--fur2)}.robot.person .mks{stroke:var(--hair);stroke-width:2.2;fill:none;stroke-linecap:round}
.robot.person .nz{fill:#2a1a18}.robot.person .nzp{fill:#d9707f}.robot.person .phl{stroke:#3a2420;stroke-width:1.1;fill:none;stroke-linecap:round}.robot.person .wsk{stroke:#3a2420;stroke-opacity:.45;stroke-width:.7;fill:none;stroke-linecap:round}.robot.person .ewh{fill:#fff}
.robot.animal .blush{opacity:.12}
.robot.person .tl{stroke:var(--skin);fill:none;stroke-linecap:round}.robot.person .tlo{stroke:#2a1410;stroke-opacity:.42;fill:none;stroke-linecap:round}.robot.person .tls{stroke:var(--hair);fill:none}
.robot.person .toe{stroke:#2a1410;stroke-opacity:.35;stroke-width:.9;fill:none;stroke-linecap:round}
.robot.sp-panda .pa .sk{fill:var(--hair)}
.robot.person .tail{transform-box:view-box;transform-origin:86px 118px}
.rb.done .robot.person .tail,.rb.cheer .robot.person .tail{animation:pp-wag .35s ease-in-out infinite alternate}
.robot.sea .pa .sk{display:none}.robot.sea .slv{stroke-width:9.5}.robot.sea .slo{stroke-width:11.2}.robot.sp-crab .pa .sk{display:inline;fill:var(--skin)}
.robot.sea .shd{opacity:.35}
.robot.person .grv{stroke:var(--hair);stroke-opacity:.35;stroke-width:1;fill:none}.robot.person .scl{stroke:var(--hair);stroke-opacity:.3;stroke-width:1;fill:none}.robot.person .mkl{stroke:#1d1d1d;stroke-width:1.2;fill:none}
.robot.person .pls{stroke:var(--hair);stroke-opacity:.45;stroke-width:1.1;fill:none}.robot.person .shl{stroke:color-mix(in srgb,var(--hair) 70%,#000);stroke-width:2.2;fill:none}
.robot.person .leg{stroke:var(--hair);stroke-width:3;fill:none;stroke-linecap:round;stroke-linejoin:round}.robot.person .stk{stroke:var(--skin);stroke-width:2.4;stroke-linecap:round}.robot.person .stk2{stroke:var(--hair);stroke-width:1;fill:none;stroke-linecap:round}
.robot.person .spout{stroke:#9fd8ff;stroke-width:2;fill:#9fd8ff;stroke-linecap:round}.robot.person .spout path{fill:none}
.robot.person .bubs circle{fill:#bfe6ff;fill-opacity:.25;stroke:#dff4ff;stroke-opacity:.8;stroke-width:.8;animation:pp-bub 3.2s ease-in infinite}
.robot.person .bubs circle:nth-child(2){animation-delay:.8s}.robot.person .bubs circle:nth-child(3){animation-delay:1.6s}.robot.person .bubs circle:nth-child(4){animation-delay:.4s}.robot.person .bubs circle:nth-child(5){animation-delay:2.2s}
@keyframes pp-bub{0%{transform:translateY(8px);opacity:0}20%{opacity:1}100%{transform:translateY(-26px);opacity:0}}
.rb.idle .robot.sea .bod,.rb.done .robot.sea .bod{animation:sea-float 3.4s ease-in-out infinite}
@keyframes sea-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}
.rb.sleep .robot.sea .bubs circle{animation-duration:6s}
@keyframes pp-wag{from{transform:rotate(-7deg)}to{transform:rotate(9deg)}}
.robot.stick{filter:drop-shadow(0 0 .9px var(--halo)) drop-shadow(0 0 .9px var(--halo))}
.robot.stick .ln{stroke:var(--ink);stroke-width:var(--lw);fill:none;stroke-linecap:round;stroke-linejoin:round}
.robot.stick .hdc{fill:var(--head);stroke:var(--ink);stroke-width:var(--lw)}.robot.stick.fh .hdc{fill:var(--ink)}
.robot.stick .gl2{stroke:var(--ink);stroke-width:1.5;fill:#dff3ff;fill-opacity:.2}.robot.stick.fh .gl2{stroke:var(--head)}
.robot.stick .shades{fill:#121014}.robot.stick .shine{stroke:#fff;stroke-opacity:.7;stroke-width:1;stroke-linecap:round}
.robot.stick .hair{fill:var(--ink)}.robot.stick .hairl{stroke:var(--ink);stroke-width:2.2;fill:none;stroke-linecap:round}
.robot.stick .xcf{fill:var(--xc)}.robot.stick .xcs{stroke:var(--xc);stroke-width:1.6;fill:none}.robot.stick .xcd{stroke:#000;stroke-opacity:.3;stroke-width:1;fill:none}
.robot.ball .hair{fill:#2a2228}.robot.ball .hairl{stroke:#2a2228;stroke-width:2.2;fill:none;stroke-linecap:round}
.robot.person .hcf{fill:var(--hc)}.robot.person .hcd{fill:color-mix(in srgb,var(--hc) 72%,#000)}.robot.person .hk{fill:#1d1a20}
.robot.person .hcs{stroke:var(--hc);fill:none;stroke-linecap:round}.robot.person .pstr{stroke:#fff;stroke-opacity:.8;stroke-width:1.2;stroke-linecap:round}.robot.person .wht{fill:#fff}
.robot.person .gold{fill:#f6c344;stroke:#a87a12;stroke-width:1;stroke-linejoin:round}
.robot.person .stemg{stroke:#3c8a4c;stroke-width:1.6;fill:none;stroke-linecap:round}.robot.person .leaf{fill:#6cc46a;stroke:#2f7a3a;stroke-width:.8}
.robot.person .antl{stroke:#2a2228;stroke-width:1.6;stroke-linecap:round}
.robot.person .mln{stroke:var(--eye);stroke-width:1.8;fill:none;stroke-linecap:round;stroke-linejoin:round}.robot.person .mfl{fill:var(--eye)}
.robot.person .scw{fill:#fff;stroke:#1a1418;stroke-width:.8}.robot.person .pup{fill:#1a1418}
.robot.stick .mfl{fill:var(--eye)}
.robot.toy{filter:drop-shadow(0 1px 1.2px rgba(0,0,0,.35))}
.robot.toy .t1{fill:var(--c1)}.robot.toy .t1d{fill:color-mix(in srgb,var(--c1) 72%,#000)}.robot.toy .t1l{fill:color-mix(in srgb,var(--c1) 70%,#fff)}
.robot.toy .t2{fill:var(--c2)}.robot.toy .tk{fill:#2a2228}.robot.toy .twh{fill:#fff}.robot.toy .tsk{fill:#f3d3b5}.robot.toy .ol{stroke:#1a1418;stroke-opacity:.45;stroke-width:1}
.robot.toy .tch{fill:#e0685a;opacity:.45}.robot.toy .tnr{fill:#e8343f}.robot.toy .tfp{fill:#eef2f6;stroke:#59606a;stroke-width:.8}.robot.toy .tpn{fill:#2a2f36}
.robot.toy .trv{fill:#59606a}.robot.toy .tks{stroke:#59606a;stroke-width:2.2;fill:none;stroke-linecap:round;stroke-linejoin:round}
.robot.toy .tsp{stroke:#9aa1aa;stroke-width:2;fill:none;stroke-linejoin:round}.robot.toy .tstr{stroke:#fff;stroke-width:2.6;fill:none}
.robot.toy .tstw{stroke:#fff;stroke-width:1.8}.robot.toy .tstw2{stroke:#fff;stroke-width:.7;stroke-dasharray:1 1}
.robot.toy .tbr{fill:none;stroke:var(--c2);stroke-width:1.6}.robot.toy .tlt{fill:var(--c2);font:800 17px/1 system-ui,sans-serif}
.robot.toy .tbt{fill:#1a1418}.robot.toy .tbh{fill:#fff;opacity:.7}
.robot.toy .ta{stroke:var(--ac);stroke-width:var(--aw);fill:none;stroke-linecap:round}.robot.toy .taf{fill:var(--hand);stroke:#1a1418;stroke-opacity:.35;stroke-width:.8}
.robot.toy .hair{fill:#2a2228}.robot.toy .hairl{stroke:#2a2228;stroke-width:2.2;fill:none;stroke-linecap:round}
.robot.toy .eh,.robot.toy .ef{stroke-width:1.8}
.robot.toy .tst{stroke:var(--c1);stroke-width:6;fill:none;stroke-linecap:round}.robot.toy .tks2{stroke:color-mix(in srgb,var(--c1) 72%,#000);stroke-width:2.4;fill:none;stroke-linecap:round}
.robot.toy .twin{fill:#bfe3f5;stroke:#1a1418;stroke-opacity:.45;stroke-width:1}.robot.toy .tlamp{fill:#fff8d6;stroke:#59606a;stroke-width:1.2}.robot.toy .tbm{fill:#c9ced6}
.robot.toy .hcs2{fill:var(--hc);stroke:#1a1418;stroke-opacity:.45;stroke-width:1}
.robot.fam-car .eh,.robot.fam-car .ef{stroke-width:2.2}
.rb.idle .robot.fam-car .bod,.rb.done .robot.fam-car .bod{animation:car-idle 2.6s ease-in-out infinite}
.rb.working .robot.fam-car .bod{animation:car-rev .16s linear infinite alternate}
@keyframes car-idle{0%,100%{transform:translateY(0)}50%{transform:translateY(.8px)}}
@keyframes car-rev{from{transform:translate(-.5px,0)}to{transform:translate(.5px,-.6px)}}
.rb.idle .robot.fam-monster.ty-blob .bod,.rb.done .robot.fam-monster.ty-blob .bod{transform-box:view-box;transform-origin:60px 122px;animation:bl-idle 2.4s ease-in-out infinite}
.robot.toy .tkey{transform-box:view-box;transform-origin:85px 98px}
.rb.working .robot.toy .tkey,.rb.idle .robot.toy .tkey{animation:ty-key 1.2s linear infinite}
.robot.toy.ty-top .bod{transform-box:view-box;transform-origin:60px 123px}
.rb.working .robot.toy.ty-top .bod{animation:ty-wob .45s ease-in-out infinite alternate}
.robot.toy.ty-jack .bod{transform-box:view-box;transform-origin:60px 123px}
.rb.needs .robot.toy.ty-jack .bod,.rb.cheer .robot.toy.ty-jack .bod{animation:ty-boing .6s ease-in-out infinite}
@keyframes ty-key{0%,100%{transform:scaleY(1)}50%{transform:scaleY(-1)}}
@keyframes ty-wob{from{transform:rotate(-5deg)}to{transform:rotate(5deg)}}
@keyframes ty-boing{0%,100%{transform:scaleY(1)}40%{transform:scaleY(1.06) translateY(-3px)}70%{transform:scaleY(.97)}}
.robot.ball{filter:drop-shadow(0 1px 1.2px rgba(0,0,0,.35))}
.robot.ball .bl{fill:var(--c1)}.robot.ball .bo{fill:none;stroke:#1a1418;stroke-opacity:.45;stroke-width:1.3}.robot.ball .bhl{fill:#fff;opacity:.55}
.robot.ball .bp{fill:var(--c2)}.robot.ball .bpy{fill:#ffd35a}.robot.ball .bpb{fill:#4f8ff0}
.robot.ball .bps{stroke:var(--c2);stroke-width:1.6;fill:none;stroke-linecap:round}.robot.ball .bps.tn{stroke-width:2.6}.robot.ball .bps.sw{stroke-width:2.4;opacity:.9}
.robot.ball .bld{fill:color-mix(in srgb,var(--c1) 82%,#000)}
.robot.ball .lb{stroke:var(--xc);stroke-width:2.8;fill:none;stroke-linecap:round}.robot.ball .lbf{fill:var(--xc)}
.robot.ball .eh,.robot.ball .ef{stroke-width:2.2}
.robot.ball .bod{transform-box:view-box;transform-origin:60px 124px}
.rb.idle .robot.ball .bod,.rb.done .robot.ball .bod{animation:bl-idle 2.8s ease-in-out infinite}
.rb.thinking .robot.ball .bod{animation:rb-sway 2.2s ease-in-out infinite}
.rb.working .robot.ball .bod{animation:bl-bounce .55s ease-in-out infinite}
.rb.needs .robot.ball .bod,.rb.cheer .robot.ball .bod{animation:bl-jump .7s ease-in-out infinite}
.rb.sleep .robot.ball .bod{animation:bl-sleep 4s ease-in-out infinite}
.rb.stale .robot.ball .bod{animation:none;transform:scale(1.05,.93)}
@keyframes bl-idle{0%,100%{transform:scale(1,1)}50%{transform:scale(1.03,.97)}}
.tpatch{fill:color-mix(in srgb,var(--c1) 40%,#3a2618)}.tclaw{stroke:#efe3cc;stroke-width:1.4;fill:none;stroke-linecap:round}.tfur{stroke:color-mix(in srgb,var(--c1) 70%,#000);stroke-width:1.2;fill:none;stroke-linecap:round}.tnos{fill:color-mix(in srgb,var(--c2) 45%,#3a1a1a)}.ttail{stroke:var(--c1);stroke-width:2.6;fill:none;stroke-linecap:round}
.rb.idle .robot.ty-sloth .bod,.rb.done .robot.ty-sloth .bod{transform-box:view-box;transform-origin:60px 122px;animation:sl-sway 5s ease-in-out infinite}
@keyframes sl-sway{0%,100%{transform:rotate(-2.5deg)}50%{transform:rotate(2.5deg)}}

@keyframes bl-bounce{0%,100%{transform:translateY(0) scale(1.04,.96)}50%{transform:translateY(-5px) scale(.98,1.02)}}
@keyframes bl-jump{0%,100%{transform:translateY(0) scale(1.08,.9)}35%{transform:translateY(-15px) scale(.95,1.06)}60%{transform:translateY(-15px) scale(1,1)}}
@keyframes bl-sleep{0%,100%{transform:scale(1.04,.95)}50%{transform:scale(1.07,.92)}}
.robot.person .gls{stroke:#2a2226;stroke-width:1.3;fill:#dff3ff;fill-opacity:.14}
.robot.person .bean{fill:var(--c2)}.robot.person .bean2{fill:color-mix(in srgb,var(--c2) 80%,#000)}
.robot.person .lapl{fill:#c9ced6;stroke:#59606a;stroke-width:1}.robot.person .lapb{fill:#8e959e;stroke:#59606a;stroke-width:1}.robot.person .lapdot{fill:var(--light)}
.robot.person .tdots{fill:#fff;stroke:#2c001e;stroke-width:.8;display:none}
.robot.person .eh,.robot.person .ef{stroke-width:1.8}
.rb .robot.person .gear{display:none!important}
.robot.person .pa,.robot.person .mth,.robot.person .lap{display:none}
.robot.person .pa.dn,.robot.person .mth.base{display:inline}
.rb.working .robot.person .pa.dn{display:none}.rb.working .robot.person .pa.ty,.rb.working .robot.person .lap{display:inline}
.rb.needs .robot.person .pa.dn.r,.rb.thinking .robot.person .pa.dn.r{display:none}
.rb.needs .robot.person .pa.rs,.rb.thinking .robot.person .pa.ch,.rb.thinking .robot.person .tdots{display:inline}
.rb.cheer .robot.person .pa.dn,.rb.cheer .robot.person .pa.ty,.rb.cheer .robot.person .pa.rs,.rb.cheer .robot.person .pa.ch,.rb.cheer .robot.person .lap{display:none}
.rb.cheer .robot.person .pa.up{display:inline}
.rb.needs .robot.person .mth.base,.rb.done .robot.person .mth.base,.rb.cheer .robot.person .mth.base,.rb.sleep .robot.person .mth.base,.rb.wince .robot.person .mth.base,.rb.stale .robot.person .mth.base,.rb.dizzy .robot.person .mth.base{display:none}
.rb.needs .robot.person .mth.o,.rb.done .robot.person .mth.grin,.rb.cheer .robot.person .mth.grin,.rb.sleep .robot.person .mth.calm,.rb.wince .robot.person .mth.wavy,.rb.stale .robot.person .mth.wavy,.rb.dizzy .robot.person .mth.wavy{display:inline}
.rb.sleep .robot.person .mth.grin,.rb.cheer .robot.person .mth.o,.rb.wince .robot.person .mth.o,.rb.wince .robot.person .mth.grin{display:none}
.rb.needs .robot.person .brows{transform:translateY(-1.6px)}.rb.stale .robot.person .brows,.rb.wince .robot.person .brows{transform:translateY(.8px)}
.rb.thinking .robot.person .pu{transform:translate(1px,-1.3px)}
.robot.person .brows{transition:transform .3s}
.robot.person .pa.rs{transform-box:view-box;transform-origin:86px 88px}
.robot.person .hd{transform-box:view-box;transform-origin:60px 82px}
@media (prefers-reduced-motion:no-preference){
.rb.working .robot.person .bod{animation:pp-bob 1.8s ease-in-out infinite}
.rb.working .robot.person .hd{animation:pp-nod 1.8s ease-in-out infinite}
.rb.working .robot.person .pa.ty.l{animation:pp-type .22s ease-in-out infinite alternate}
.rb.working .robot.person .pa.ty.r{animation:pp-type .22s ease-in-out .11s infinite alternate}
.rb.needs .robot.person .pa.rs{animation:pp-wave .4s ease-in-out infinite alternate}
.rb.needs .robot.person .bod{animation:rb-hop .8s ease-in-out infinite}
.rb.thinking .robot.person .bod{animation:rb-breathe 3s ease-in-out infinite}
.rb.thinking .robot.person .hd{transform:rotate(-4deg)}
.rb.thinking .robot.person .tdots circle{animation:pp-dot 1.4s ease-in-out infinite}
.rb.thinking .robot.person .tdots circle:nth-child(2){animation-delay:.25s}.rb.thinking .robot.person .tdots circle:nth-child(3){animation-delay:.5s}
.rb.sleep .robot.person .hd{transform:rotate(6deg)}
}
@keyframes pp-bob{50%{transform:translateY(.8px)}}
@keyframes pp-nod{50%{transform:rotate(1.5deg)}}
@keyframes pp-type{to{transform:translateY(1.6px)}}
@keyframes pp-wave{from{transform:rotate(-6deg)}to{transform:rotate(10deg)}}
@keyframes pp-dot{0%,100%{opacity:.35}50%{opacity:1}}
.robot.imgc .im{display:none}.robot.imgc .imnone{fill:none;stroke:#fff;stroke-opacity:.5;stroke-width:2;stroke-dasharray:5 4}.robot.imgc .imnonet{fill:#fff;opacity:.7;font:600 8px/1 sans-serif}
.rb.idle .robot.imgc .im.s-idle,.rb.thinking .robot.imgc .im.s-thinking,.rb.working .robot.imgc .im.s-working,.rb.needs .robot.imgc .im.s-needs,.rb.done .robot.imgc .im.s-done,.rb.stale .robot.imgc .im.s-stale,.rb.compacting .robot.imgc .im.s-compacting{display:inline}
.rb.sleep .robot.imgc .im:not(.s-sleep){display:none!important}.rb.sleep .robot.imgc .im.s-sleep{display:inline!important}
.robot.imgc .im{filter:drop-shadow(0 1px 1.5px rgba(0,0,0,.35))}.rb.stale .robot.imgc .im{filter:saturate(.7) drop-shadow(0 1px 1.5px rgba(0,0,0,.35))}
.rb.needs .robot.imgc .im{filter:drop-shadow(0 0 3px #ff3d6e) drop-shadow(0 0 6px rgba(255,61,110,.8))}
`;
  const stops = (list) => list.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join("");
  const DEFS = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>' +
    // materials: reflections laid over the base colour
    `<linearGradient id="rb-m-steel" x1="0" y1="0" x2="1" y2="0">${stops([[0, "#fff", 0.2], [0.3, "#000", 0], [0.55, "#000", 0.2], [0.8, "#fff", 0.16], [1, "#000", 0.22]])}</linearGradient>` +
    '<pattern id="rb-brush" width="6" height="2" patternUnits="userSpaceOnUse"><rect width="6" height=".6" fill="#fff" opacity=".18"/><rect y="1" width="6" height=".4" fill="#000" opacity=".08"/></pattern>' +
    `<linearGradient id="rb-m-chrome" x1="0" y1="0" x2="0" y2="1">${stops([[0, "#fff", 0.85], [0.24, "#fff", 0.1], [0.4, "#000", 0.62], [0.47, "#fff", 0.75], [0.68, "#000", 0.25], [0.9, "#fff", 0.2], [1, "#000", 0.3]])}</linearGradient>` +
    `<radialGradient id="rb-m-plastic" cx=".35" cy=".3" r=".8">${stops([[0, "#fff", 0.55], [0.35, "#fff", 0.15], [1, "#fff", 0]])}</radialGradient>` +
    // wear
    `<radialGradient id="rb-dirt">${stops([[0, "#3a2814", 0.75], [1, "#3a2814", 0]])}</radialGradient>` +
    `<linearGradient id="rb-grime" x1="0" y1="0" x2="0" y2="1">${stops([[0, "#2c1e10", 0], [0.5, "#2c1e10", 0], [1, "#2c1e10", 0.6]])}</linearGradient>` +
    `<radialGradient id="rb-rust">${stops([[0, "#a8481a", 0.95], [0.55, "#7a3412", 0.8], [1, "#5a2508", 0]])}</radialGradient>` +
    '<pattern id="rb-hazard" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="#f2c14e"/><rect width="4" height="8" fill="#1d1820"/></pattern>' +
    '<radialGradient id="rb-light" cx=".36" cy=".26" r=".65"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>' +
    '<pattern id="pp-knit" width="3" height="3" patternUnits="userSpaceOnUse"><rect width="1.4" height="1.4" fill="#000" opacity=".08"/><rect x="1.5" y="1.5" width="1.4" height="1.4" fill="#fff" opacity=".22"/></pattern>' +
    '<linearGradient id="rb-shade" x1="0" y1="0" x2="1" y2="1"><stop offset=".45" stop-color="#1a1016" stop-opacity="0"/><stop offset="1" stop-color="#1a1016" stop-opacity=".4"/></linearGradient></defs></svg>';

  /** Add the robots' stylesheet and shared gradients to a document, once. */
  function install(doc) {
    if (doc.getElementById("rb-defs")) return;
    const st = doc.createElement("style");
    st.id = "rb-css";
    st.textContent = CSS;
    doc.head.appendChild(st);
    const wrap = doc.createElement("div");
    wrap.id = "rb-defs";
    wrap.innerHTML = DEFS;
    doc.body.appendChild(wrap);
  }
  /** Draw a robot into el (which gets class "rbh" and the robot's colours). */
  function paint(el, spec) {
    const s = clean(spec);
    install(el.ownerDocument);
    el.classList.add("rbh");
    el.classList.toggle("hover", s.move === "hover");
    el.style.setProperty("--c1", s.c1);
    el.style.setProperty("--c2", s.c2);
    el.style.setProperty("--c3", s.c3);
    el.style.setProperty("--eye", s.eye);
    if (s.kind === "stick") {
      el.style.setProperty("--ink", s.ink);
      el.style.setProperty("--head", s.headc);
      el.style.setProperty("--halo", light(s.ink) ? "#1a1418" : "#ffffff");
    }
    if (s.kind === "stick" || s.kind === "ball" || has(SETS, s.kind)) {
      el.style.setProperty("--hc", s.hc);
      el.style.setProperty("--xc", s.kind === "stick" ? s.xc : s.c3);
    }
    if (s.kind === "person") {
      el.style.setProperty("--skin", s.skin);
      el.style.setProperty("--hair", s.hairc);
      el.style.setProperty("--hair2", s.hair2);
      el.style.setProperty("--sleeve", s.species === "panda" ? s.hairc : s.species !== "human" ? s.skin : s.top === "twotone" ? s.c2 : s.c1);
      el.style.setProperty("--pc", s.pc);
      el.style.setProperty("--fur2", s.fur2);
    }
    el.innerHTML = svg(s);
    return s;
  }
  // The word for how worn a robot is, from its wear (0 to 100).
  const wearWord = (w) => (w >= 80 ? "scrapyard" : w >= 60 ? "battered" : w >= 40 ? "weathered" : w >= 15 ? "used" : "like new");
  const describe = (spec) => {
    const s = clean(spec);
    if (s.kind === "image") {
      const n = Object.keys(s.imgs).length;
      return n ? `Pictures · ${n} of ${Object.keys(IMG_SLOTS).length} poses (${Object.keys(s.imgs).map((k) => IMG_SLOTS[k].toLowerCase()).join(", ")})` : "Pictures · none yet";
    }
    if (s.kind === "stick") {
      return ["Stick figure", STICK.build[s.build].toLowerCase()].concat(s.hat !== "none" ? [HATS[s.hat].toLowerCase()] : [], s.extra !== "none" ? [STICK.extra[s.extra].toLowerCase()] : [], [STICK.face[s.face].toLowerCase()]).join(" · ");
    }
    if (s.kind === "ball") {
      return ["Ball", BALL.pattern[s.pattern].toLowerCase(), BALL.eyes[s.eyes].toLowerCase()].concat(s.hat !== "none" ? [HATS[s.hat].toLowerCase()] : []).join(" · ");
    }
    if (has(SETS, s.kind)) {
      return [SETS[s.kind].type[s.type], SETS[s.kind].eyes[s.eyes].toLowerCase()].concat(s.hat !== "none" ? [HATS[s.hat].toLowerCase()] : []).join(" · ");
    }
    if (s.kind === "person" && s.species !== "human") {
      return [PERSON.species[s.species]].concat(s.glasses !== "none" ? [PERSON.glasses[s.glasses].toLowerCase()] : [], s.acc !== "none" ? [PERSON.acc[s.acc].toLowerCase()] : []).join(" · ");
    }
    if (s.kind === "person") {
      return [PERSON.face[s.face] + " face", PERSON.hair[s.hair].toLowerCase()]
        .concat(s.beard !== "none" ? [PERSON.beard[s.beard].toLowerCase()] : [], s.glasses !== "none" ? [PERSON.glasses[s.glasses].toLowerCase()] : [], [PERSON.top[s.top].toLowerCase()]).join(" · ");
    }
    const wear = wearWord(s.wear);
    return [PARTS.body[s.body], PARTS.eyes[s.eyes], PARTS.move[s.move], PARTS.arms[s.arms]]
      .concat(s.acc !== "none" ? [PARTS.acc[s.acc]] : [], [PARTS.material[s.material].toLowerCase(), wear]).join(" · ");
  };

  const api = { PARTS, RANGES, PALETTE, DEFAULTS, PERSON, ANIMALS, STICK, BALL, TOY, REEF, MONSTER, CAR, CRITTER, SETS, G_RANGES, randomStick, randomBall, randomToy, P_RANGES, P_PALETTE, SKINS, IMG_SLOTS, clean, random, svg, paint, install, describe, wearWord };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Robots = api;
})(typeof window !== "undefined" ? window : globalThis);
