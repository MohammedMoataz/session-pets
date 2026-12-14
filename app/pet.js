// One pet window: shows one Claude Code session's state.
(() => {
  const REMIND_AFTER = 3 * 60; // one reminder chime if still waiting for you
  const DOZE_AFTER = 20 * 60; // left alone this long in Done or Ready, the pet dozes off
  const REACT_FOR = 2.8; // seconds a cheer or wince lasts
  const DIZZY_FOR = 25; // seconds the pet looks dizzy when the session seems to go in circles
  const CTX_SHOW = 50; // the fuel gauge shows from this much context used
  const ASKS = { AskUserQuestion: "Has a question", ExitPlanMode: "Plan ready for you" };
  const STATES = ["idle", "thinking", "working", "needs", "done", "stale", "compacting"];
  const CHIME = [880, 1318.5];

  const $ = (id) => document.getElementById(id);
  const pet = $("pet");
  const bub = $("bub");
  const txt = $("txt");
  const sub = $("sub");
  const tag = $("tag");
  const char = $("char");
  const moreEl = $("more");
  const askEl = $("ask");
  const qbox = $("qbox");
  const qopts = $("qopts");
  const todoEl = $("todo");
  const todoArc = $("todoArc");
  const todoTxt = $("todoTxt");
  const fuel = $("fuel");
  const filesEl = $("files");
  const batt = $("batt");

  let rec = null;
  let shown = null; // state class currently shown
  let reminded = false;
  let robotJson = "";
  let reactSeen = null; // the last reaction played, by its time
  let reacting = null; // { kind, until }
  let loopSeen = null; // the last "going in circles" chimed, by its time
  let questionJson = "";

  const now = () => Date.now() / 1000;
  const ago = (secs) => {
    const m = Math.floor(secs / 60);
    if (m < 1) return "";
    if (m < 60) return `${m} min`;
    const h = Math.floor(m / 60);
    return `${h} h`;
  };
  const base = (p) => String(p).split("/").pop();

  // ---------- sound: a soft chime, this session's own tune, or its name spoken ----------
  let audio = null;
  function chime() {
    if (!rec || rec.muted) return;
    if (rec.sound === "voice") return window.pets.say();
    const notes = rec.sound === "tune" && Array.isArray(rec.tune) ? rec.tune : CHIME;
    try {
      audio = audio || new AudioContext();
      const t = audio.currentTime;
      notes.forEach((freq, i) => {
        const at = i * 0.16;
        const osc = audio.createOscillator();
        const gain = audio.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0, t + at);
        gain.gain.linearRampToValueAtTime(0.16, t + at + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, t + at + 0.5);
        osc.connect(gain).connect(audio.destination);
        osc.start(t + at);
        osc.stop(t + at + 0.55);
      });
    } catch {}
  }

  // ---------- what the bubble says ----------
  // The app decides the state (see state.js); this only words it.
  function view(r) {
    const dozing = (r.state === "done" || r.state === "idle") && now() - (r.since || now()) > DOZE_AFTER;
    const cls = STATES.includes(r.state) ? r.state : "idle";
    if (reacting && reacting.until > now()) {
      const what = reacting.kind === "cheer" ? "Tests pass" : "Tests failed";
      return { cls: r.state === "needs" ? "needs" : cls, text: what, extra: reacting.kind };
    }
    if (r.loop && now() - r.loop.at < DIZZY_FOR && ["working", "thinking", "stale"].includes(r.state)) {
      return { cls, text: "Going in circles?", sub: r.loop.why, extra: "dizzy" };
    }
    switch (r.state) {
      case "stale":
        return { cls: "stale", text: `No change for ${ago(r.quiet) || "10 min"}` };
      case "thinking":
        return { cls: "thinking", text: "Thinking…" };
      case "compacting":
        return { cls: "compacting", text: "Tidying up its memory…" };
      case "working":
      {
        const long = ago(now() - (r.since || now()));
        return { cls: "working", text: r.tool ? (long ? `${r.tool} · ${long}` : r.tool) : long ? `Working · ${long}` : "Working" };
      }
      case "needs": {
        if (r.question) return { cls: "needs", text: r.ask && r.ask.agent ? `${r.ask.agent} asks` : "Has a question" };
        if (r.ask) {
          const who = r.ask.agent ? `${r.ask.agent}: ` : "";
          return { cls: "needs", text: `${who}${r.ask.tool}${r.ask.full ? " · " + r.ask.full : ""}` };
        }
        if (ASKS[r.tool]) return { cls: "needs", text: ASKS[r.tool] };
        const tool = r.tool || (/\buse (\w+)/.exec(r.detail || "") || [])[1];
        if (tool) return { cls: "needs", text: `Needs you · allow ${tool}?` };
        if (r.detail === "input needed") return { cls: "needs", text: "Needs your answer" };
        return { cls: "needs", text: "Needs you" };
      }
      case "done": {
        const since = ago(now() - (r.since || now()));
        const word = r.ack ? "Seen" : "Done";
        if (dozing) return { cls: "done", text: `Dozing · done ${since} ago`, sub: r.summary, extra: "sleep" };
        return { cls: "done", text: since ? `${word} · ${since} ago` : r.ack ? "Seen · your turn" : "Done · your turn", sub: r.summary };
      }
      default:
        return dozing ? { cls: "idle", text: "Dozing · ready", extra: "sleep" } : { cls: "idle", text: "Ready" };
    }
  }

  function paintQuestion(r) {
    const q = r.question;
    const json = JSON.stringify([q, r.answerable, r.ask && r.ask.id]);
    if (json === questionJson) return;
    questionJson = json;
    qbox.hidden = !q;
    qopts.innerHTML = "";
    if (!q) return;
    $("qtxt").textContent = q.q;
    qopts.classList.toggle("look", !r.answerable);
    for (const label of q.opts) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = label;
      b.title = r.answerable ? `Answer "${label}"` : "Open the terminal to answer";
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        if (r.answerable && rec.ask) {
          window.pets.answer(rec.ask.id, { answer: label });
          qbox.hidden = true;
          txt.textContent = `Answered: ${label}`;
          reshape();
        } else window.pets.focus();
      });
      qopts.appendChild(b);
    }
  }

  function paint() {
    if (!rec) return;
    const v = view(rec);
    if (v.cls !== shown) {
      pet.classList.remove(...STATES);
      pet.classList.add(v.cls);
      if (v.cls === "needs" && shown !== null && now() - (rec.since || 0) < 30) chime();
      if (v.cls !== "needs") reminded = false;
      shown = v.cls;
    }
    for (const x of ["sleep", "cheer", "wince", "dizzy"]) pet.classList.toggle(x, v.extra === x);
    pet.classList.toggle("ack", Boolean(rec.ack));
    pet.classList.toggle("tired", Boolean(rec.limits && rec.limits.worst >= 95));
    document.body.classList.toggle("seen", Boolean(rec.seen));
    if (v.cls === "needs" && !reminded && now() - (rec.since || now()) > REMIND_AFTER) {
      reminded = true;
      chime();
    }
    txt.textContent = v.text;
    sub.hidden = !v.sub;
    sub.textContent = v.sub || "";
    bub.title = [rec.name, rec.cwd, rec.ask ? `${rec.ask.tool}: ${rec.ask.full}` : rec.tool && rec.detail ? `${rec.tool}: ${rec.detail}` : "", v.sub || ""].filter(Boolean).join("\n");

    // Allow / Deny right on the pet, while the hook waits for it; a question gets its options instead
    paintQuestion(rec);
    askEl.hidden = !rec.ask || Boolean(rec.question);
    if (rec.ask) askEl.dataset.id = rec.ask.id;
    $("askMore").textContent = rec.ask && rec.ask.more > 0 ? `+${rec.ask.more} more` : "";

    // Claude's task list: "3 of 7"
    const t = rec.tasks;
    todoEl.hidden = !t || !t.total;
    if (t && t.total) {
      const frac = t.done / t.total;
      todoArc.setAttribute("stroke-dasharray", `${(frac * 94.2).toFixed(1)} 94.2`);
      todoTxt.textContent = `${t.done}/${t.total}`;
      todoEl.title = `${t.done} of ${t.total} tasks done${t.active ? "\nNow: " + t.active : ""}`;
      todoEl.classList.toggle("all", t.done === t.total);
    }

    // context used, as a fuel gauge
    const ctx = typeof rec.ctx === "number" ? rec.ctx : null;
    fuel.hidden = ctx === null || ctx < CTX_SHOW;
    if (!fuel.hidden) {
      $("fuelLvl").style.height = `${Math.min(100, ctx) * 0.42}px`;
      fuel.classList.toggle("warn", ctx >= 80 && ctx < 92);
      fuel.classList.toggle("danger", ctx >= 92);
      fuel.title = `Context ${ctx}% used${ctx >= 80 ? "\nNearly full: /compact or wrap up before it compacts on its own" : ""}`;
    }

    // files changed this turn
    const files = rec.files || [];
    filesEl.hidden = !files.length;
    if (files.length) {
      filesEl.textContent = `✎ ${files.length}`;
      filesEl.title = `Changed this turn:\n${files.slice(0, 12).map((f) => base(f.path) + (f.n > 1 ? ` (${f.n})` : "")).join("\n")}${files.length > 12 ? `\n…and ${files.length - 12} more` : ""}\nClick to open one in VS Code`;
    }

    // near the 5-hour or weekly limit
    const lim = rec.limits;
    batt.hidden = !lim;
    if (lim) {
      batt.textContent = `${lim.worst}%`;
      batt.classList.toggle("tired", lim.worst >= 95);
      batt.title = `Usage: ${lim.text}`;
    }
    fitBubble();
    paintCard();
    reshape();
  }

  // The summary under the bubble: 2 lines, up to 5 while the mouse is on the bubble, and fewer whenever the
  // bubble would reach past the top of the window (its first line, the state, must always show).
  let bubHover = false;
  function fitBubble() {
    sub.style.display = "";
    if (sub.hidden) return;
    let n = bubHover ? 5 : 2;
    sub.style.webkitLineClamp = String(n);
    while (bub.getBoundingClientRect().top < 2 && n > 1) sub.style.webkitLineClamp = String(--n);
    if (bub.getBoundingClientRect().top < 2) sub.style.display = "none";
  }
  bub.addEventListener("mouseenter", () => { bubHover = true; fitBubble(); reshape(); });
  bub.addEventListener("mouseleave", () => { bubHover = false; fitBubble(); reshape(); });

  // ---------- the hover card: details and quick actions while the mouse rests on the pet ----------
  const card = $("card");
  let cardTimer = null;
  function paintCard() {
    if (!rec || card.hidden) return;
    const v = view(rec);
    card.style.setProperty("--pc", /^#[0-9a-f]{6}$/i.test(rec.colour || "") ? rec.colour : "#9d8f98");
    $("cName").textContent = rec.name || rec.project || "claude";
    const long = ago(now() - (rec.since || now()));
    const where = rec.cwd ? rec.cwd.replace(/^\/home\/[^/]+/, "~") : "";
    const stateText = long && !/ago|min|h\b/.test(v.text) ? `${v.text} · ${long}` : v.text;
    $("cState").textContent = where ? `${stateText} · ${where}` : stateText; // one line, so the card fits
    $("cState").title = [stateText, rec.cwd].filter(Boolean).join("\n");
    const detail = rec.ask ? `${rec.ask.tool}: ${rec.ask.full || rec.ask.detail || ""}` : rec.tool && rec.detail ? `${rec.tool}: ${rec.detail}` : v.sub || rec.summary || "";
    $("cDetail").hidden = !detail;
    $("cDetail").textContent = detail;
    $("cWhere").hidden = true; // (the folder is on the state line)
    $("cLogs").hidden = $("cStop").hidden = !rec.bg;
    $("cOpen").textContent = rec.bg ? "Open" : "Terminal";
  }
  function showCard() {
    clearTimeout(cardTimer);
    cardTimer = setTimeout(() => {
      if (pet.classList.contains("dragging")) return;
      card.hidden = false;
      pet.classList.add("carded");
      paintCard();
      reshape();
    }, 450);
  }
  function hideCard(soon) {
    clearTimeout(cardTimer);
    cardTimer = setTimeout(() => {
      card.hidden = true;
      pet.classList.remove("carded");
      reshape();
    }, soon ? 0 : 350);
  }
  // an open bundle stays open while the mouse is on any of its pets (at most one message every 2 s)
  let hoverSent = 0;
  document.addEventListener("mousemove", () => {
    if (Date.now() - hoverSent < 2000) return;
    hoverSent = Date.now();
    window.pets.hover();
  });
  for (const el of [char, tag, card]) {
    el.addEventListener("mouseenter", showCard);
    el.addEventListener("mouseleave", () => hideCard(false));
  }
  document.addEventListener("mousedown", () => { if (card.hidden) clearTimeout(cardTimer); }, true);
  for (const [id, what] of [["cOpen", "open"], ["cLogs", "logs"], ["cStop", "stop"]]) {
    $(id).addEventListener("click", (e) => {
      e.stopPropagation();
      hideCard(true);
      window.pets.act(what);
    });
  }

  // Only the bubble, the card, the robot, its label and the badges take clicks.
  const sayEl = $("say");
  const win = window.petWindow(pet, () => [bub, char, tag, ...(sayEl.hidden ? [] : [sayEl]), ...(card.hidden ? [] : [card]), ...[moreEl, todoEl, fuel, filesEl, batt].filter((el) => !el.hidden)], char, {
    onClick: () => window.pets.focus(), // jump to this session's terminal
  });
  const reshape = win.reshape;

  for (const [id, behavior] of [["allow", "allow"], ["deny", "deny"]]) {
    $(id).addEventListener("click", (e) => {
      e.stopPropagation();
      if (!askEl.dataset.id) return;
      window.pets.answer(askEl.dataset.id, { behavior });
      askEl.hidden = true;
      txt.textContent = behavior === "allow" ? "Allowed" : "Denied";
      reshape();
    });
  }
  filesEl.addEventListener("click", (e) => {
    e.stopPropagation();
    window.pets.files();
  });

  // Playful pets (main: play.js): out of the bundle for a stroll, a chat or a high-five. Only the picture changes.
  const POSES = ["walk", "stand", "wave", "sit"];
  window.pets.onPlay((p) => {
    pet.classList.toggle("play", Boolean(p.on));
    pet.classList.remove(...POSES.map((x) => "pose-" + x));
    if (p.on && POSES.includes(p.pose)) pet.classList.add("pose-" + p.pose);
    char.classList.toggle("face-left", Boolean(p.on && p.face < 0));
    const text = p.on ? String(p.say || "") : "";
    sayEl.hidden = !text;
    sayEl.textContent = text;
    sayEl.classList.toggle("big", /^\p{Extended_Pictographic}+$/u.test(text));
    if (p.on) card.hidden = true;
    reshape();
  });

  window.pets.onState((r) => {
    const first = rec === null;
    rec = r;
    const json = JSON.stringify(r.robot || Robots.DEFAULTS[0]);
    if (json !== robotJson) {
      robotJson = json;
      Robots.paint(char, r.robot || Robots.DEFAULTS[0]);
    }
    tag.textContent = r.name || r.project || "claude";
    const scale = [0.72, 1, 1.2].includes(r.scale) ? r.scale : 1;
    document.body.style.setProperty("--s", scale);
    document.body.classList.toggle("small", scale < 1);
    // the project's colour: a stripe on the name tag (see "Colour for …" in the pet's menu)
    tag.style.boxShadow = /^#[0-9a-f]{6}$/i.test(r.colour || "") ? `inset 5px 0 0 ${r.colour}, 0 0 0 1.5px ${r.colour}99` : "";
    tag.style.paddingLeft = r.colour ? "13px" : "";
    tag.title = `${r.robot ? r.robot.name + " · " : ""}${r.cwd || ""}\nClick the robot to open its terminal`;
    document.title = `Session pet: ${r.name}`;
    // Subagents have their own small windows; past four they show here as "+N".
    moreEl.hidden = !(r.more > 0);
    moreEl.textContent = `+${r.more || 0}`;
    moreEl.title = `${r.more || 0} more subagent${r.more === 1 ? "" : "s"} running`;
    document.body.classList.toggle("quiet", Boolean(r.quiet));
    // A test run just ended: cheer or wince once (not for old news when the pet starts)
    if (r.react && r.react.at !== reactSeen) {
      if (reactSeen !== null || now() - r.react.at < 15) {
        reacting = { kind: r.react.kind, until: now() + REACT_FOR };
        setTimeout(paint, REACT_FOR * 1000 + 50);
      }
      reactSeen = r.react.at;
    } else if (!r.react) reactSeen = reactSeen ?? 0;
    // Going in circles: chime once, look dizzy for a while
    if (r.loop && r.loop.at !== loopSeen) {
      if (now() - r.loop.at < DIZZY_FOR) {
        chime();
        setTimeout(paint, DIZZY_FOR * 1000 + 50);
      }
      loopSeen = r.loop.at;
    }
    paint();
    setTimeout(reshape, 650); // after a quiet-mode resize
    if (first && rec.state === "needs" && now() - (rec.since || 0) < 30) chime();
  });

  setInterval(paint, 15000); // keeps "Done · 4 min ago", dozing and the stale check current
})();
