// Playful pets, just for fun:
//  - Wander: when every session has rested a while, a few pets come out and stroll along the bottom of the screen,
//    pause, sit, stretch, and go back after a couple of minutes (or run back as soon as something happens).
//  - Chat: two pets that meet trade a line or two built from today's real numbers (files, tests, time, helpers).
//  - High-five: when a session finishes, it and another resting pet come out, high-five and go back.
// Only the picture changes (walk = the Working pose, wave = Needs you, sit = Dozing, stand = Ready); a session's
// state is never touched. A playing pet stays out of the bundle until it is back (main.js crowd() checks pet.playing).
"use strict";

const BUSY = new Set(["working", "thinking", "compacting", "stale"]);
const TICK = 50; // ms between steps
const WALK = 55; // px per second
const RUN = 200;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

module.exports = function play(d) {
  // d: { pets, screen, WIN_W, WIN_H, groupWin(), bundling(), bundleOpen(), crowd(), drawCables(), settings(), quiet(), factsFor(pet) }
  let scene = null; // the one thing playing now: { kind, aborted, actors: Map }
  let ticker = null;
  let nextWander = Date.now() + 2 * 60_000;
  let nextChat = Date.now() + rnd(4, 8) * 60_000; // (bundle mode off: chats in place)

  const on = (what) => {
    const s = d.settings() || {};
    return s[what] !== false && !d.quiet();
  };
  const resting = (p) => p.ready && p.hiddenWhile === null && ["idle", "done"].includes(p.payload.state) && !p.payload.ask && !p.kids.size && !p.win.isDestroyed();

  // ---------- actors: one per pet that is out playing ----------
  function show(actor) {
    const { pet } = actor;
    if (pet.win.isDestroyed()) return;
    pet.win.webContents.send("play", { on: true, pose: actor.pose, face: actor.face, say: actor.say || "" });
  }
  function join(pet, x, y) {
    const [wx, wy] = pet.win.getPosition();
    const actor = { pet, x: x ?? wx, y: y ?? wy, home: { x: x ?? wx, y: y ?? wy }, pose: "stand", face: 1, say: "", goal: null };
    pet.playing = true;
    pet.win.setPosition(Math.round(actor.x), Math.round(actor.y));
    scene.actors.set(pet.key, actor);
    show(actor);
    return actor;
  }
  function leave(actor, jump) {
    const { pet } = actor;
    if (jump && !pet.win.isDestroyed()) pet.win.setPosition(Math.round(actor.home.x), Math.round(actor.home.y));
    pet.playing = false;
    if (scene) scene.actors.delete(pet.key);
    if (!pet.win.isDestroyed()) pet.win.webContents.send("play", { on: false });
    if (actor.goal) actor.goal.done();
  }
  function setPose(actor, pose, face) {
    actor.pose = pose;
    if (face) actor.face = face;
    show(actor);
  }

  // Walking: every actor with a goal takes a step each tick; walkTo resolves when it gets there (or play stops).
  function step() {
    if (!scene) return stopTicker();
    let moving = false;
    for (const a of scene.actors.values()) {
      if (!a.goal || a.pet.win.isDestroyed()) continue;
      moving = true;
      const g = a.goal;
      const dx = g.x - a.x;
      const dy = g.y - a.y;
      const dist = Math.hypot(dx, dy);
      const s = (g.speed * TICK) / 1000;
      if (dist <= s) {
        a.x = g.x;
        a.y = g.y;
        a.goal = null;
        a.pose = "stand";
        show(a);
        g.done();
      } else {
        a.x += (dx / dist) * s;
        a.y += (dy / dist) * s;
      }
      a.pet.win.setPosition(Math.round(a.x), Math.round(a.y));
    }
    if (!moving) stopTicker();
  }
  function stopTicker() {
    clearInterval(ticker);
    ticker = null;
  }
  function walkTo(actor, x, y, speed = WALK) {
    return new Promise((resolve) => {
      if (actor.goal) actor.goal.done();
      if (!scene || (scene.aborted && speed < RUN) || !scene.actors.has(actor.pet.key)) return resolve();
      const face = Math.abs(x - actor.x) > 2 ? Math.sign(x - actor.x) : actor.face;
      actor.goal = { x, y, speed, done: resolve };
      setPose(actor, "walk", face);
      if (!ticker) ticker = setInterval(step, TICK);
    });
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  async function say(actor, text, ms = 3800) {
    if (!scene || scene.aborted || !scene.actors.has(actor.pet.key)) return;
    actor.say = text;
    show(actor);
    await wait(ms);
    actor.say = "";
    if (scene && scene.actors.has(actor.pet.key)) show(actor);
  }

  // ---------- where they play ----------
  function stage(anchor) {
    const wa = d.screen.getDisplayNearestPoint({ x: anchor.x + d.WIN_W / 2, y: anchor.y + d.WIN_H / 2 }).workArea;
    return {
      wa,
      floor: wa.y + wa.height - d.WIN_H + 6, // the name tag just above the bottom edge
      clampX: (x) => Math.min(Math.max(x, wa.x), wa.x + wa.width - d.WIN_W),
      toCentre: anchor.x + d.WIN_W / 2 > wa.x + wa.width / 2 ? -1 : 1,
    };
  }
  /** Where a pet comes out from: the bundle when it is folded in, else where it stands. */
  function startOf(pet) {
    const g = d.groupWin();
    if (pet.folded && g && !g.isDestroyed()) {
      const [x, y] = g.getPosition();
      return { x, y };
    }
    const [x, y] = pet.win.getPosition();
    return { x, y };
  }
  function begin(kind) {
    scene = { kind, aborted: false, actors: new Map() };
    return scene;
  }
  function end(s) {
    for (const a of [...s.actors.values()]) leave(a, true);
    if (scene === s) scene = null;
    d.crowd();
    d.drawCables();
  }
  async function goHome(s, speed) {
    await Promise.all([...s.actors.values()].map((a) => walkTo(a, a.home.x, a.home.y, speed)));
  }

  // ---------- chat: two lines from today's real numbers ----------
  const mins = (s) => {
    const m = Math.round((s || 0) / 60);
    return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min` : ""}`.trim() : `${m} min`;
  };
  function lines(a, b) {
    const A = d.factsFor(a.pet) || {};
    const B = d.factsFor(b.pet) || {};
    const opts = [];
    if (A.files > 0) opts.push([`I changed ${A.files} file${A.files === 1 ? "" : "s"} today 😎`, B.files < A.files ? `Show-off. I'm at ${B.files || 0}.` : `Cute. I did ${B.files}.`]);
    if (A.pass > 0) opts.push([`My tests passed ${A.pass} time${A.pass === 1 ? "" : "s"} today ✅`, B.fail > 0 ? `Mine failed ${B.fail} time${B.fail === 1 ? "" : "s"} 😬` : B.pass > 0 ? `Mine too. ${B.pass}, actually.` : "Never ran any. Living dangerously."]);
    if (A.fail > 1) opts.push([`My tests failed ${A.fail} times today 😩`, B.fail ? `Only ${B.fail} for me. Hang in there.` : "Mine are all green. Just saying."]);
    if (A.busy >= 300) opts.push([`I worked ${mins(A.busy)} today ⏱`, B.busy < A.busy ? `I took it easy: ${mins(B.busy)}.` : `Rookie numbers. ${mins(B.busy)} here.`]);
    if (A.agents > 0) opts.push([`I called in ${A.agents} helper${A.agents === 1 ? "" : "s"} today 🤖`, B.agents ? `${B.agents} for me. Teamwork!` : "I work alone. 🕶"]);
    if (A.asks > 2) opts.push([`I asked for permission ${A.asks} times 🙋`, B.asks < A.asks ? `So polite. I asked ${B.asks || 0}.` : `Ha, I asked ${B.asks}.`]);
    if (a.pet.payload.state === "done") opts.push([`Done ${mins(Date.now() / 1000 - (a.pet.payload.since || 0))} ago. Nap time 😴`, "Same. Wake me up for the next PR."]);
    opts.push(pick([["Quiet day, huh?", "Shh… they might hear you and give us work."], ["Nice view down here.", "Better than staring at logs all day."]]));
    return pick(opts.slice(0, -1).length ? opts.slice(0, -1) : opts);
  }
  async function chat(a, b) {
    const [l1, l2] = lines(a, b);
    setPose(a, "stand", Math.sign(b.x - a.x) || 1);
    setPose(b, "stand", Math.sign(a.x - b.x) || -1);
    await say(a, l1);
    await say(b, l2);
  }

  // ---------- wander ----------
  async function wander(force) {
    const all = [...d.pets.values()].filter(resting);
    if (!all.length) return;
    const s = begin("wander");
    const cast = all.sort(() => Math.random() - 0.5).slice(0, 4);
    const st = stage(startOf(cast[0]));
    for (const pet of cast) {
      const from = startOf(pet);
      join(pet, from.x, from.y);
    }
    d.crowd(); // out of the bundle
    const until = Date.now() + (force ? 90_000 : rnd(120, 180) * 1000);
    const spot = () => st.clampX(rnd(st.wa.x, st.wa.x + st.wa.width - d.WIN_W));
    await Promise.all([...s.actors.values()].map((a) => walkTo(a, spot(), st.floor)));
    let chatted = 0;
    while (!s.aborted && Date.now() < until && s.actors.size) {
      const actors = [...s.actors.values()];
      if (on("chat") && actors.length >= 2 && chatted < 3 && Math.random() < 0.45) {
        const [a, b] = actors.sort(() => Math.random() - 0.5);
        const mid = st.clampX((a.x + b.x) / 2);
        await Promise.all([walkTo(a, st.clampX(mid - 75), st.floor), walkTo(b, st.clampX(mid + 75), st.floor)]);
        if (!s.aborted) await chat(a, b);
        chatted++;
      } else {
        await Promise.all(actors.map(async (a) => {
          await wait(rnd(500, 3000));
          const r = Math.random();
          if (r < 0.2) { setPose(a, "sit"); await wait(rnd(5000, 9000)); }
          else if (r < 0.32) { setPose(a, "wave"); await wait(1400); }
          if (!s.aborted) await walkTo(a, spot(), st.floor);
        }));
      }
      await wait(rnd(800, 2500));
    }
    await goHome(s, s.aborted ? RUN : WALK * 1.6);
    end(s);
    nextWander = Date.now() + rnd(8, 15) * 60_000;
  }

  // ---------- high-five when a session finishes ----------
  async function highFive(done) {
    const others = [...d.pets.values()].filter((p) => p !== done && resting(p));
    if (!others.length || !resting(done)) return;
    const [dx, dy] = done.win.getPosition();
    const mate = others.sort((p, q) => {
      const [px, py] = p.win.getPosition();
      const [qx, qy] = q.win.getPosition();
      return Math.hypot(px - dx, py - dy) - Math.hypot(qx - dx, qy - dy);
    })[0];
    const s = begin("highfive");
    const fromBundle = done.folded;
    const fromA = startOf(done);
    const fromB = startOf(mate);
    const a = join(done, fromA.x, fromA.y);
    const b = join(mate, fromB.x, fromB.y);
    d.crowd();
    const st = stage(fromA);
    if (fromBundle || (fromA.x === fromB.x && fromA.y === fromB.y)) {
      // out of the bundle: both step out toward the middle of the screen, then meet
      const dir = st.toCentre;
      await Promise.all([walkTo(a, st.clampX(fromA.x + dir * 380), fromA.y), walkTo(b, st.clampX(fromA.x + dir * 150), fromA.y)]);
      const mid = (a.x + b.x) / 2;
      await Promise.all([walkTo(a, mid + Math.sign(a.x - b.x || 1) * 58, a.y, WALK * 1.5), walkTo(b, mid + Math.sign(b.x - a.x || -1) * 58, b.y, WALK * 1.5)]);
    } else {
      // the mate walks over to the one that finished
      const side = Math.sign(b.x - a.x) || 1;
      await walkTo(b, st.clampX(a.x + side * 116), a.y, WALK * 2);
    }
    if (!s.aborted) {
      setPose(a, "wave", Math.sign(b.x - a.x) || 1);
      setPose(b, "wave", Math.sign(a.x - b.x) || -1);
      const f = d.factsFor(done) || {};
      await Promise.all([say(a, "✋", 1600), say(b, "✋", 1600)]);
      await say(b, f.busy >= 120 ? `Nice! ${mins(f.busy)} of work, done. 🎉` : "Nice work! 🎉", 2600);
    }
    await goHome(s, s.aborted ? RUN : WALK * 1.8);
    end(s);
  }

  // ---------- chat in place (bundle mode off: the pets stand at their own spots) ----------
  async function chatInPlace() {
    const all = [...d.pets.values()].filter((p) => resting(p) && !p.folded && p.win.isVisible());
    let best = null;
    for (const p of all) for (const q of all) {
      if (p === q) continue;
      const [px, py] = p.win.getPosition();
      const [qx, qy] = q.win.getPosition();
      const dist = Math.hypot(px - qx, py - qy);
      if (dist < 700 && (!best || dist < best.dist)) best = { p, q, dist };
    }
    if (!best) return;
    const s = begin("chat");
    const a = join(best.p);
    const b = join(best.q);
    await chat(a, b);
    end(s);
  }

  // ---------- when to play ----------
  /** Every scan: a session that stopped resting sends everyone home. */
  function onChange(pet, before) {
    if (scene && scene.actors.has(pet.key) && !resting(pet)) {
      leave(scene.actors.get(pet.key), true);
      stop();
    } else if (scene && scene.kind === "wander" && !resting(pet) && pet.ready) stop();
    if (!scene && BUSY.has(before) && pet.payload.state === "done" && on("highfive")) highFive(pet).catch(() => {});
  }
  /** Run home now (the bundle was opened, a pet was dragged or clicked, quiet mode came on). */
  function stop() {
    if (!scene || scene.aborted) return;
    scene.aborted = true;
    for (const a of scene.actors.values()) {
      a.say = "";
      if (a.goal) a.goal.done();
    }
  }
  /** Every 20 s: time for a stroll? */
  function check() {
    if (scene) {
      if (d.bundleOpen()) halt();
      else if (d.quiet()) stop();
      return;
    }
    if (d.quiet() || d.bundleOpen()) return;
    const all = [...d.pets.values()].filter((p) => p.ready && p.hiddenWhile === null);
    if (!all.length || !all.every(resting)) return;
    const restingFor = Date.now() / 1000 - Math.max(...all.map((p) => p.payload.since || 0));
    if (on("wander") && Date.now() >= nextWander && restingFor >= 180) {
      wander(false).catch(() => {});
    } else if (on("chat") && !d.bundling() && Date.now() >= nextChat && restingFor >= 120) {
      nextChat = Date.now() + rnd(8, 15) * 60_000;
      chatInPlace().catch(() => {});
    }
  }

  /** Back at once, no walking (the bundle is being opened and lays the pets out itself). */
  function halt() {
    if (!scene) return;
    const s = scene;
    s.aborted = true;
    scene = null;
    for (const a of [...s.actors.values()]) leave(a, true);
    s.actors.clear(); // (the scene's own wrap-up then has nobody left to move)
    stopTicker();
    d.crowd();
  }

  return {
    onChange,
    check,
    stop,
    halt,
    /** The pet was clicked or picked up: it stops playing where it is; the others go home. */
    release(pet) {
      if (!scene || !scene.actors.has(pet.key)) return;
      const a = scene.actors.get(pet.key);
      a.home = { x: a.x, y: a.y };
      leave(a, false);
      stop();
    },
    playNow() {
      if (scene) return;
      if (![...d.pets.values()].some(resting)) return false;
      wander(true).catch(() => {});
      return true;
    },
    busy: () => Boolean(scene),
  };
};
