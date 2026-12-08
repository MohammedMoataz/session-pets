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
        return { cls: "working", text: r.tool ? (r.detail ? `${r.tool} · ${r.detail}` : r.tool) : "Working" };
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
    reshape();
  }

  // Only the bubble, the robot, its label and the badges take clicks.
  const win = window.petWindow(pet, () => [bub, char, tag, ...[moreEl, todoEl, fuel, filesEl, batt].filter((el) => !el.hidden)], char, {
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

  window.pets.onState((r) => {
    const first = rec === null;
    rec = r;
    const json = JSON.stringify(r.robot || Robots.DEFAULTS[0]);
    if (json !== robotJson) {
      robotJson = json;
      Robots.paint(char, r.robot || Robots.DEFAULTS[0]);
    }
    tag.textContent = r.name || r.project || "claude";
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
