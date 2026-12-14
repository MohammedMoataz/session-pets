// "New Claude session": the dock icon, its window (launch.html) and its right-click shortcuts.
//
// Recent folders come from Claude Code's own prompt history (~/.claude/history.jsonl) and its background
// jobs, newest first. Starting runs `claude --bg [task]` in the folder; a folder Claude Code has not been
// trusted in yet cannot start in the background, so that one opens an interactive `claude` in a terminal,
// where the trust question is asked. The dock launcher is ~/.local/share/applications/claude-new-session.desktop;
// it is rewritten as the recent folders change, so its right-click shortcuts follow them.
const { execFile, spawn } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const HOME = os.homedir();
const DESKTOP_FILE = path.join(process.env.XDG_DATA_HOME || path.join(HOME, ".local", "share"), "applications", "claude-new-session.desktop");
const SHORTCUTS = 5;

module.exports = function launcher({ claudeBin, appDir, notify }) {
  const tilde = (p) => (p === HOME ? "~" : p.startsWith(HOME + "/") ? "~" + p.slice(HOME.length) : p);
  const isDir = (p) => {
    try {
      return fs.statSync(p).isDirectory();
    } catch {
      return false;
    }
  };

  /** Folders Claude Code was used in, newest first (not the home folder: it cannot start in the background). */
  function recentFolders(extra) {
    const last = new Map();
    const seen = (p, t) => {
      if (typeof p !== "string" || !p.startsWith("/") || p === HOME) return;
      if ((last.get(p) || 0) < t) last.set(p, t);
    };
    try {
      for (const line of fs.readFileSync(path.join(HOME, ".claude", "history.jsonl"), "utf8").split("\n")) {
        if (!line) continue;
        try {
          const e = JSON.parse(line);
          seen(e.project, Number(e.timestamp) || 0);
        } catch {}
      }
    } catch {}
    const jobs = path.join(HOME, ".claude", "jobs");
    try {
      for (const d of fs.readdirSync(jobs)) {
        try {
          const s = JSON.parse(fs.readFileSync(path.join(jobs, d, "state.json"), "utf8"));
          seen(s.originCwd || s.cwd, Date.parse(s.updatedAt) || 0);
        } catch {}
      }
    } catch {}
    if (extra) seen(extra, Date.now());
    return [...last.entries()]
      .filter(([p]) => !p.includes("/.claude/") && isDir(p))
      .sort((a, b) => b[1] - a[1])
      .slice(0, 15)
      .map(([p]) => ({ path: p, label: tilde(p) }));
  }

  const term = (cwd, args) =>
    new Promise((resolve) => execFile("gnome-terminal", ["--working-directory", cwd, "--", claudeBin, ...args], { timeout: 10_000 }, (err) => resolve(!err)));

  /** Start a session in cwd. how: "bg" (its pet shows it) or "open" (also opens it in a terminal). */
  function start({ cwd, task, how }) {
    return new Promise((resolve) => {
      if (typeof cwd !== "string" || !isDir(cwd)) return resolve({ ok: false, error: "That folder does not exist." });
      task = typeof task === "string" ? task.slice(0, 20_000) : "";
      const child = spawn(claudeBin, ["--bg", ...(task ? [task] : [])], { cwd, stdio: ["ignore", "pipe", "pipe"] });
      let out = "";
      child.stdout.on("data", (d) => (out += d));
      child.stderr.on("data", (d) => (out += d));
      const kill = setTimeout(() => child.kill(), 60_000);
      child.on("error", (err) => {
        clearTimeout(kill);
        resolve({ ok: false, error: `Could not run claude: ${err.message}` });
      });
      child.on("close", async (code) => {
        clearTimeout(kill);
        const id = (/backgrounded\s*\S\s*([\w-]+)/.exec(out) || [])[1];
        if (code === 0 && id) {
          if (how === "open") await term(cwd, ["attach", id]);
          return resolve({ ok: true, id });
        }
        if (/not trusted/i.test(out)) {
          // the trust question needs an interactive session: open one there, with the task
          const ok = await term(cwd, task ? [task] : []);
          if (ok) notify("Opened in a terminal", `${tilde(cwd)} is new to Claude Code: answer its trust question there.`);
          return resolve(ok ? { ok: true, interactive: true } : { ok: false, error: "This folder is not trusted yet, and no terminal could be opened." });
        }
        resolve({ ok: false, error: out.trim().split("\n").slice(-3).join(" ").slice(0, 300) || `claude exited with ${code}` });
      });
    });
  }

  /** The dock launcher, with a right-click shortcut for each of the most recent folders. */
  function writeDesktop() {
    const q = (s) => `"${String(s).replace(/[\\"`$]/g, (c) => "\\" + c).replace(/%/g, "%%")}"`;
    const script = path.join(appDir, "new-session.sh");
    const icon = path.join(appDir, "icon.png");
    const folders = recentFolders().slice(0, SHORTCUTS);
    const ids = folders.map((_f, i) => `folder${i + 1}`);
    const lines = [
      "[Desktop Entry]",
      "Type=Application",
      "Name=New Claude session",
      "Comment=Start a Claude Code session in one of your projects",
      `Exec=${q(script)} --new-session`,
      `Icon=${icon}`,
      "Terminal=false",
      "Categories=Development;",
      "StartupNotify=false",
      `Actions=${ids.join(";")}${ids.length ? ";" : ""}`,
      "",
      ...folders.flatMap((f, i) => [
        `[Desktop Action ${ids[i]}]`,
        `Name=New session in ${f.label.replace(/[\r\n]/g, " ")}`,
        `Exec=${q(script)} ${q("--new-session-in=" + f.path)}`,
        "",
      ]),
    ];
    const text = lines.join("\n");
    try {
      if (fs.existsSync(DESKTOP_FILE) && fs.readFileSync(DESKTOP_FILE, "utf8") === text) return;
      fs.mkdirSync(path.dirname(DESKTOP_FILE), { recursive: true });
      fs.writeFileSync(DESKTOP_FILE + ".tmp", text);
      fs.renameSync(DESKTOP_FILE + ".tmp", DESKTOP_FILE);
    } catch (err) {
      console.error("writing the dock launcher:", err.message);
    }
  }

  return { recentFolders, start, writeDesktop, DESKTOP_FILE };
};
