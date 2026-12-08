#!/usr/bin/env node
// Print the last 14 days of the end-of-day report as JSON, for the project page's "Your days"
// section (db collection `days`, one document per date). Claude runs this when you say
// "sync my days" and writes each entry with db_write.
const path = require("path");
const os = require("os");
const { createStats } = require("./stats.js");

const stats = createStats(path.join(os.homedir(), ".claude", "pets", "days"));
const out = stats.dates().slice(0, 14).map((d) => stats.report(d)).filter((d) => d.sessions.length);
process.stdout.write(JSON.stringify(out, null, 1) + "\n");
