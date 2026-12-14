// Turns `claude logs` output into plain text. That output is a background session's screen as it was drawn: cursor
// moves (down a line, to column N), clears and colours, not lines of text. Shown as it is, it reads as words run
// together with ^M marks. This replays it on a screen and returns what the screen ended up showing.
"use strict";

/** @param {string} raw what `claude logs` printed. @returns {string} the session's last screen, as text. */
function render(raw, width = 400) {
  let rows = [[]];
  let r = 0;
  let c = 0;
  const row = (i) => {
    while (rows.length <= i) rows.push([]);
    return rows[i];
  };
  const re = /\x1b\[([0-9;?]*)([A-Za-z])|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[()][A-Z0-9]|\x1b.|\r|\n|[\s\S]/gu;
  let m;
  while ((m = re.exec(raw))) {
    const s = m[0];
    if (m[2]) {
      const n = parseInt(m[1] || "1", 10) || 1;
      switch (m[2]) {
        case "H":
        case "f": {
          const [a, b] = (m[1] || "").split(";");
          r = (+a || 1) - 1;
          c = (+b || 1) - 1;
          break;
        }
        case "B": case "E": r += n; if (m[2] === "E") c = 0; break;
        case "A": case "F": r = Math.max(0, r - n); if (m[2] === "F") c = 0; break;
        case "C": c += n; break;
        case "D": c = Math.max(0, c - n); break;
        case "G": c = n - 1; break;
        case "K": {
          const x = row(r);
          if (m[1] === "2") x.length = 0;
          else if (m[1] === "1") for (let i = 0; i <= c && i < x.length; i++) x[i] = " ";
          else x.length = Math.min(x.length, c);
          break;
        }
        case "J":
          if (m[1] === "2" || m[1] === "3") rows = [[]];
          else if (!m[1] || m[1] === "0") { row(r).length = Math.min(row(r).length, c); rows.length = r + 1; }
          break;
      }
    } else if (s === "\r") c = 0;
    else if (s === "\n") r++;
    else if (s.length === 1 && s.charCodeAt(0) < 32) continue;
    else if (s[0] !== "\x1b") {
      if (c >= width) { r++; c = 0; }
      const x = row(r);
      while (x.length < c) x.push(" ");
      x[c++] = s;
    }
  }
  return rows
    .map((x) => Array.from(x, (ch) => ch ?? " ").join("").trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

module.exports = { render };

// node screen.js < raw-logs  → the text
if (require.main === module) {
  let raw = "";
  process.stdin.setEncoding("utf8");
  process.stdin.on("data", (d) => (raw += d));
  process.stdin.on("end", () => process.stdout.write(render(raw) + "\n"));
}
