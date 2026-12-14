// Warns before the Claude Code login runs out, so background sessions do not stop overnight.
// Asks `claude auth status` (no token is read here) once an hour and keeps only two fields: whether you
// are logged in and when that login expires (loginExpiresAt).
const { execFile } = require("child_process");

const WARN_HOURS = 48; // the tray shows it from two days before
const URGENT_HOURS = 6;

module.exports = function login({ claudeBin, onChange }) {
  let state = { known: false, loggedIn: true, expires: 0 };

  function check() {
    execFile(claudeBin, ["auth", "status"], { timeout: 30_000 }, (err, out) => {
      let s;
      try {
        s = JSON.parse(String(out || ""));
      } catch {
        return; // could not tell: keep what we knew
      }
      const next = { known: true, loggedIn: s.loggedIn !== false, expires: Date.parse(s.loginExpiresAt || "") || 0 };
      if (JSON.stringify(next) !== JSON.stringify(state)) {
        state = next;
        onChange(level());
      }
    });
  }

  /** null when all is well, else { level: "soon" | "urgent" | "expired", hours, text } */
  function level() {
    if (!state.known) return null;
    if (!state.loggedIn) return { level: "expired", hours: 0, text: "Claude login expired: log in again" };
    if (!state.expires) return null;
    const hours = (state.expires - Date.now()) / 3600_000;
    if (hours <= 0) return { level: "expired", hours: 0, text: "Claude login expired: log in again" };
    if (hours > WARN_HOURS) return null;
    const left = hours < 1 ? `${Math.max(1, Math.round(hours * 60))} min` : hours < 36 ? `${Math.round(hours)} h` : `${Math.round(hours / 24)} days`;
    const when = new Date(state.expires).toLocaleString([], { weekday: "short", hour: "2-digit", minute: "2-digit" });
    return { level: hours <= URGENT_HOURS ? "urgent" : "soon", hours, text: `Claude login expires in ${left} (${when})` };
  }

  return {
    start() {
      check();
      setInterval(check, 3600_000);
      setInterval(() => onChange(level()), 10 * 60_000); // the hours left keep counting down
    },
    check,
    level,
    expires: () => state.expires, // ms, 0 when not known
  };
};
