#!/usr/bin/env python3
"""Build index.html (the artifact page) from page.html, filling in the real code:
{{HOOKS}} from hooks/hooks.json, {{REPORT}} from hooks/report.py, {{ROBOTS}} from app/robots.js, {{DAYREPORT}} from app/day-report.js."""
import html, json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
HOME = os.path.expanduser("~")
s = open(os.path.join(HERE, "page.html")).read()
hooks = json.load(open(os.path.join(HERE, "hooks", "hooks.json")))["hooks"]
lines = ["{", '  "hooks": {']
for n, (k, ents) in enumerate(hooks.items()):
    rows = []
    for e in ents:
        m = f'"matcher": "{e["matcher"]}", ' if "matcher" in e else ""
        h = e["hooks"][0]
        rows.append(f'{{ {m}"hooks": [{{ "type": "command", "command": "{h["command"]}", "timeout": {h.get("timeout", 5)} }}] }}')
    lines.append(f'    "{k}": [\n      ' + ",\n      ".join(rows) + "\n    ]" + ("," if n < len(hooks) - 1 else ""))
lines += ["  }", "}"]
text = "\n".join(lines)
json.loads(text)
robots = open(os.path.join(HERE, "app", "robots.js")).read()
assert "</script" not in robots
s = s.replace("{{HOOKS}}", html.escape(text, quote=False))
s = s.replace("{{REPORT}}", html.escape(open(os.path.join(HERE, "hooks", "report.py")).read(), quote=False))
s = s.replace("{{ROBOTS}}", robots)
dayreport = open(os.path.join(HERE, "app", "day-report.js")).read()
assert "</script" not in dayreport
s = s.replace("{{DAYREPORT}}", dayreport)
open(os.path.join(HERE, "index.html"), "w").write(s)
scripts = re.findall(r"<script>(.*?)</script>", s, re.S)
open(sys.argv[1] if len(sys.argv) > 1 else os.devnull, "w").write("\n;\n".join(scripts))
print("built index.html,", len(s.splitlines()), "lines")
