// Answer the oldest waiting permission (or question) from the keyboard.
// Enter allows, D denies, Esc closes and leaves it to the terminal; 1-4 pick a question's option.
(() => {
  const $ = (id) => document.getElementById(id);
  let ask = null;
  function show(a) {
    ask = a;
    if (!a) return;
    $("who").textContent = `${a.name}${a.agent ? " · subagent " + a.agent : ""}${a.more ? ` · ${a.more} more waiting` : ""}`;
    const q = a.question;
    $("what").textContent = q ? q.q : `Allow ${a.tool}?`;
    $("full").hidden = Boolean(q) || !a.full;
    $("full").textContent = a.full || "";
    $("opts").hidden = !q;
    $("btns").querySelector("#allow").hidden = $("btns").querySelector("#deny").hidden = Boolean(q);
    $("opts").innerHTML = "";
    if (q) q.opts.forEach((label, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = `${i + 1}  ${label}`;
      b.addEventListener("click", () => send({ answer: label }));
      $("opts").appendChild(b);
    });
    $("keys").innerHTML = q
      ? "<kbd>1</kbd>–<kbd>" + q.opts.length + "</kbd> choose · <kbd>Esc</kbd> leave it for the terminal"
      : "<kbd>Enter</kbd> allow · <kbd>D</kbd> deny · <kbd>Esc</kbd> leave it for the terminal";
    (q ? $("opts").firstChild : $("allow")).focus();
  }
  function send(reply) {
    if (!ask) return;
    window.pets.askReply(ask.id, reply);
    ask = null;
  }
  $("allow").addEventListener("click", () => send({ behavior: "allow" }));
  $("deny").addEventListener("click", () => send({ behavior: "deny" }));
  $("later").addEventListener("click", () => window.pets.askReply(null, null));
  document.addEventListener("keydown", (e) => {
    if (!ask) return;
    if (e.key === "Escape") return window.pets.askReply(null, null);
    if (ask.question) {
      const i = Number(e.key) - 1;
      if (i >= 0 && i < ask.question.opts.length) send({ answer: ask.question.opts[i] });
      return;
    }
    const onOtherButton = e.target instanceof Element && e.target.closest("button:not(#allow)");
    if (e.key === "Enter" && !onOtherButton) { e.preventDefault(); send({ behavior: "allow" }); }
    else if (e.key === "d" || e.key === "D") send({ behavior: "deny" });
  });
  window.pets.onAsk(show);
})();
