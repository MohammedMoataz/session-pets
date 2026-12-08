#!/usr/bin/env node
// Add the session pets hooks (hooks/hooks.json) to ~/.claude/settings.json, or take them out.
//   node hooks/settings.js install     adds every hook that is not there yet (a backup is kept first)
//   node hooks/settings.js uninstall   removes every hook that runs pets/report.py
// Other hooks and settings are left as they are.
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const FILE = path.join(os.homedir(), ".claude", "settings.json");
const OURS = (entry) => (entry.hooks || []).some((h) => String(h.command || "").includes("pets/report.py"));
const mode = process.argv[2];
if (mode !== "install" && mode !== "uninstall") {
  console.error("usage: node hooks/settings.js install|uninstall");
  process.exit(2);
}

let settings = {};
if (fs.existsSync(FILE)) {
  try {
    settings = JSON.parse(fs.readFileSync(FILE, "utf8"));
  } catch (err) {
    console.error(`${FILE} is not valid JSON (${err.message}); fix it first. Nothing changed.`);
    process.exit(1);
  }
}
const before = JSON.stringify(settings);
const hooks = (settings.hooks = settings.hooks || {});

if (mode === "install") {
  const wanted = JSON.parse(fs.readFileSync(path.join(__dirname, "hooks.json"), "utf8")).hooks;
  for (const [event, entries] of Object.entries(wanted)) {
    const have = (hooks[event] = hooks[event] || []);
    for (const entry of entries) {
      const same = have.some((e) => OURS(e) && (e.matcher || "") === (entry.matcher || "") && e.hooks[0].command === entry.hooks[0].command);
      if (!same) have.push(entry);
    }
  }
} else {
  for (const event of Object.keys(hooks)) {
    hooks[event] = hooks[event].filter((e) => !OURS(e));
    if (!hooks[event].length) delete hooks[event];
  }
  if (!Object.keys(hooks).length) delete settings.hooks;
}

if (JSON.stringify(settings) === before) {
  console.log(`hooks: nothing to change in ${FILE}`);
  process.exit(0);
}
fs.mkdirSync(path.dirname(FILE), { recursive: true });
if (fs.existsSync(FILE)) {
  const backup = `${FILE}.bak-pets-${new Date().toISOString().replace(/[:.]/g, "-")}`;
  fs.copyFileSync(FILE, backup);
  console.log(`hooks: backup of your settings in ${backup}`);
}
fs.writeFileSync(FILE + ".tmp", JSON.stringify(settings, null, 2) + "\n");
fs.renameSync(FILE + ".tmp", FILE);
console.log(`hooks: ${mode === "install" ? "added the session pets hooks to" : "removed the session pets hooks from"} ${FILE}`);
