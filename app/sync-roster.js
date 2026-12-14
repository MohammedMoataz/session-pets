// Write the robot roster to ~/.claude/pets/characters.json, cleaned by robots.js.
// Input on stdin: a JSON array of robot specs (as stored on the artifact page).
// Claude runs this for "sync my robots"; the app reloads the file on its own.
const fs = require("fs"), os = require("os"), path = require("path");
const Robots = require("./robots.js");
const list = JSON.parse(fs.readFileSync(0, "utf8"));
const robots = (Array.isArray(list) ? list : []).map(Robots.clean);
if (!robots.length) { console.error("no robots in input; nothing written"); process.exit(1); }
const file = path.join(os.homedir(), ".claude", "pets", "characters.json");
// image characters made locally (cropped from the user's own pictures) live only in this file: keep them
try {
  const have = new Set(robots.map((r) => r.id));
  for (const r of JSON.parse(fs.readFileSync(file, "utf8"))) if (r && r.kind === "image" && !have.has(r.id)) robots.push(Robots.clean(r));
} catch {}
fs.writeFileSync(file + ".tmp", JSON.stringify(robots, null, 2));
fs.renameSync(file + ".tmp", file);
console.log(`wrote ${robots.length} characters (${robots.filter((r) => r.kind === "person" && !r.archived).length} teammates, ${robots.filter((r) => r.kind !== "person" && !r.archived && r.enabled).length} robots in the pool, ${robots.filter((r) => r.archived).length} archived) to ${file}`);
