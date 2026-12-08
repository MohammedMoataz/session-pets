#!/usr/bin/env node
// The session pets hub (the character roster, the board and your days) served on this machine.
//
//   node hub/server.js            then open http://localhost:4777
//   PORT=5000 node hub/server.js  on another port
//
// It serves page.html, the same page that runs as a claude.ai artifact, with a small stand-in for the
// artifact runtime (window.claude.use('db' | 'assets' | 'downloads')) that keeps everything in local files:
//
//   characters  ~/.claude/pets/characters.json   the file the desktop app watches, so changes show at once
//   backlog     ~/.claude/pets/hub/backlog.json  the board
//   days        ~/.claude/pets/days/             read only, counted by the desktop app
//   pictures    ~/.claude/pets/images/<id>.<ext> where the app looks for image characters' pictures
//
// It listens on 127.0.0.1 only, answers only requests addressed to localhost, and needs no npm packages.
"use strict";
const http = require("http");
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const ROOT = path.resolve(__dirname, "..");
const APP = path.join(ROOT, "app");
const Robots = require(path.join(APP, "robots.js"));
const { createStats } = require(path.join(APP, "stats.js"));

const PORT = Number(process.env.PORT) || 4777;
const PETS = path.join(os.homedir(), ".claude", "pets");
const ROSTER_FILE = path.join(PETS, "characters.json");
const HUB_DIR = path.join(PETS, "hub");
const IMAGES_DIR = path.join(PETS, "images");
const DAYS_DIR = path.join(PETS, "days");
const DOWNLOADS = path.join(os.homedir(), "Downloads");
const MAX_BODY = 21 * 1024 * 1024;
const EXT = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };
const MIME = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif" };

// ---------- the page ----------
function buildPage() {
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const read = (...p) => fs.readFileSync(path.join(ROOT, ...p), "utf8");
  const hooks = JSON.stringify(JSON.parse(read("hooks", "hooks.json")), null, 2);
  let page = read("page.html");
  page = page.replace("{{HOOKS}}", () => esc(hooks));
  page = page.replace("{{REPORT}}", () => esc(read("hooks", "report.py")));
  page = page.replace("{{ROBOTS}}", () => read("app", "robots.js"));
  page = page.replace("{{DAYREPORT}}", () => read("app", "day-report.js"));
  const shim = read("hub", "runtime.js");
  return page.replace(/<head>/i, () => `<head>\n<script>\n${shim}\n</script>`);
}

// ---------- files ----------
function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}
function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
  fs.renameSync(tmp, file);
}

// ---------- collections: each is a list of { id, data } ----------
const collections = {
  characters: {
    list() {
      const list = readJson(ROSTER_FILE, []);
      return (Array.isArray(list) ? list : [])
        .filter((r) => r && typeof r.id === "string")
        .map((r, i) => {
          const { base, ...spec } = r; // the page loads pictures from /_blob/, not from file:// paths
          return { id: r.id, data: { ...spec, order: i } };
        });
    },
    save(docs) {
      const list = docs
        .sort((a, b) => (a.data.order ?? 0) - (b.data.order ?? 0))
        .map((d) => {
          const { order, base, ...spec } = Robots.clean({ ...d.data, id: d.id });
          return spec;
        });
      writeJson(ROSTER_FILE, list);
    },
  },
  backlog: {
    list: () => {
      const all = readJson(path.join(HUB_DIR, "backlog.json"), {});
      return Object.entries(all && typeof all === "object" ? all : {}).map(([id, data]) => ({ id, data }));
    },
    save: (docs) => writeJson(path.join(HUB_DIR, "backlog.json"), Object.fromEntries(docs.map((d) => [d.id, d.data]))),
  },
  days: {
    list() {
      if (!fs.existsSync(DAYS_DIR)) return [];
      const stats = createStats(DAYS_DIR);
      return stats
        .dates()
        .slice(0, 14)
        .map((d) => stats.report(d))
        .filter((d) => d.sessions.length)
        .map((d) => ({ id: d.date, data: d }));
    },
    save: null, // counted by the desktop app; the page only reads it
  },
};

// ---------- pictures ----------
function findPicture(id) {
  if (!/^[a-f0-9]{32}$/.test(id)) return null;
  for (const ext of Object.keys(MIME)) {
    const file = path.join(IMAGES_DIR, `${id}.${ext}`);
    if (fs.existsSync(file)) return { file, type: MIME[ext] };
  }
  return null;
}

// ---------- HTTP ----------
function send(res, code, body, type = "application/json; charset=utf-8") {
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === "string" ? body : JSON.stringify(body));
  res.writeHead(code, { "Content-Type": type, "Content-Length": buf.length, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  res.end(buf);
}
function fail(res, code, what) {
  send(res, code, { code: what });
}
function body(req) {
  return new Promise((ok, no) => {
    const parts = [];
    let size = 0;
    req.on("data", (c) => {
      size += c.length;
      if (size > MAX_BODY) {
        no(Object.assign(new Error("too big"), { status: 413 }));
        req.destroy();
      } else parts.push(c);
    });
    req.on("end", () => ok(Buffer.concat(parts)));
    req.on("error", no);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    // Only this machine's browser: refuse other host names (DNS rebinding), and writes made from
    // other web pages (they cannot send the X-Pets header without a preflight we never answer).
    const host = String(req.headers.host || "").replace(/:\d+$/, "");
    if (!["localhost", "127.0.0.1", "[::1]"].includes(host)) return fail(res, 403, "wrong-host");
    if (req.method !== "GET" && req.headers["x-pets"] !== "1") return fail(res, 403, "missing-header");

    const url = new URL(req.url, "http://localhost");
    const parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);

    if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/index.html")) {
      return send(res, 200, buildPage(), "text/html; charset=utf-8");
    }
    if (req.method === "GET" && parts[0] === "_blob" && parts.length === 2) {
      const pic = findPicture(parts[1]);
      return pic ? send(res, 200, fs.readFileSync(pic.file), pic.type) : fail(res, 404, "not-found");
    }
    if (parts[0] === "api" && collections[parts[1]]) {
      const col = collections[parts[1]];
      if (req.method === "GET" && parts.length === 2) return send(res, 200, col.list());
      const id = parts[2];
      if (parts.length !== 3 || !/^[\w.-]{1,120}$/.test(id)) return fail(res, 400, "bad-id");
      if (!col.save) return fail(res, 405, "read-only");
      const docs = col.list().filter((d) => d.id !== id);
      if (req.method === "PUT") {
        const data = JSON.parse((await body(req)).toString("utf8"));
        if (!data || typeof data !== "object" || Array.isArray(data)) return fail(res, 400, "bad-doc");
        docs.push({ id, data });
      } else if (req.method !== "DELETE") return fail(res, 405, "method");
      col.save(docs);
      return send(res, 200, { ok: true });
    }
    if (req.method === "POST" && url.pathname === "/assets") {
      const ext = EXT[String(req.headers["content-type"] || "").split(";")[0]];
      if (!ext) return fail(res, 415, "unsupported-type");
      const buf = await body(req);
      const id = crypto.randomBytes(16).toString("hex");
      fs.mkdirSync(IMAGES_DIR, { recursive: true });
      fs.writeFileSync(path.join(IMAGES_DIR, `${id}.${ext}`), buf);
      return send(res, 200, { id, contentType: MIME[ext] });
    }
    if (req.method === "POST" && url.pathname === "/downloads") {
      const name = path.basename(String(url.searchParams.get("filename") || ""));
      if (!/^[\w.() -]{1,120}$/.test(name)) return fail(res, 400, "bad-filename");
      fs.mkdirSync(DOWNLOADS, { recursive: true });
      fs.writeFileSync(path.join(DOWNLOADS, name), await body(req));
      return send(res, 200, { ok: true });
    }
    return fail(res, 404, "not-found");
  } catch (err) {
    console.error(req.method, req.url, err.message);
    fail(res, err.status || 500, err.status === 413 ? "too-big" : "error");
  }
});

server.on("error", (err) => {
  console.error(err.code === "EADDRINUSE" ? `Port ${PORT} is in use. Is the hub already running? Try PORT=4778 npm run hub.` : err.message);
  process.exit(1);
});
server.listen(PORT, "127.0.0.1", () => {
  console.log(`Session pets hub: http://localhost:${PORT}   (Ctrl+C to stop)`);
});
