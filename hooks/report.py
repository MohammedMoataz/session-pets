#!/usr/bin/env python3
"""Claude Code hook: record this session's state for the desktop session pets.

Usage (from a hook): python3 ~/.claude/pets/report.py <state>
  state: idle | thinking | working | needs | done | compacting | agent | gone

Writes ~/.claude/pets/status/<session_id>.json atomically, or deletes it for "gone".
Every error is swallowed and it always exits 0. The one time it waits is a
PermissionRequest: the terminal shows its own dialog at the same moment, and this
script waits for an Allow / Deny click on the pet (~/.claude/pets/asks, answers), giving
up as soon as the person answers in the terminal instead.
"""
import hashlib
import json
import re
import shutil
import signal
import os
import sys
import tempfile
import time
import uuid

STATUS_DIR = os.path.expanduser("~/.claude/pets/status")
# One folder per session, one file per running subagent: ~/.claude/pets/agents/<session>/<agent>.json
AGENTS_DIR = os.path.expanduser("~/.claude/pets/agents")
AGENT_TOOLS = ("Agent", "Task")  # the tool the main agent uses to start a subagent
# Tools that mean Claude is waiting on the person, not working.
ASKS_PERSON = {"AskUserQuestion": "has a question", "ExitPlanMode": "plan ready"}
PETS = os.path.expanduser("~/.claude/pets")
ASK_DIR = os.path.join(PETS, "asks")  # a permission waiting for a click on the pet
ANSWER_DIR = os.path.join(PETS, "answers")  # the pet's answer: {"behavior": "allow" | "deny"}
APPROVE_FILE = os.path.join(PETS, "approve.json")  # {"mode": "all" | "bash" | "off"}, set from the pet menu
REGISTRY_DIR = os.path.expanduser("~/.claude/sessions")
ASK_WAIT = 590  # seconds; the hook's own timeout in settings.json is 600
TEST_RUN = re.compile(
    r"(^|[\s;&|(/])(pytest|jest|vitest|mocha|phpunit|rspec|ctest)\b|\bgo test\b|\bcargo test\b|\bdotnet test\b"
    r"|\bmvn\b.*\btest\b|\bgradlew? .*\btest\b|\b(npm|yarn|pnpm|bun)( run)? test|\bmake (check|test)\b"
    r"|\bnode --test\b|python3? -m (pytest|unittest)|\btest[-_][\w-]+\.(js|ts|py|sh)\b",
    re.I)
EDIT_TOOLS = ("Edit", "Write", "MultiEdit", "NotebookEdit")  # tools that change a file
LOOP_REPEATS = 3  # the same call this many times in a row, or the same test failing this often
FAILED_OUTPUT = re.compile(r"\b[1-9]\d* (failed|failing|errors?)\b|\bFAIL(ED)?\b|Tests? failed|AssertionError", re.I)


def claude_pid():
    """Walk up from this hook's parent to the claude process, so the app can
    drop the pet if the session dies without a SessionEnd hook."""
    pid = os.getppid()
    for _ in range(6):
        try:
            with open(f"/proc/{pid}/comm") as f:
                comm = f.read().strip()
            if comm == "claude" or comm.startswith("claude"):
                return pid
            with open(f"/proc/{pid}/stat") as f:
                pid = int(f.read().rsplit(")", 1)[1].split()[1])
        except (OSError, ValueError, IndexError):
            return None
        if pid <= 1:
            return None
    return None


def tool_detail(name, inp):
    if not isinstance(inp, dict):
        return ""
    if name == "Bash":
        text = inp.get("description") or inp.get("command", "")
    elif "file_path" in inp:
        text = os.path.basename(str(inp["file_path"]))
    elif "pattern" in inp:
        text = inp["pattern"]
    elif "url" in inp:
        text = inp["url"].split("//")[-1].split("/")[0]
    elif "description" in inp:
        text = inp["description"]
    else:
        text = ""
    text = " ".join(str(text).split())
    return text[:60]


def write_json(folder, path, record):
    os.makedirs(folder, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=folder, prefix=".tmp-")
    with os.fdopen(fd, "w") as f:
        json.dump(record, f)
    os.replace(tmp, path)  # atomic: the app never reads half a file


def read_json(path):
    try:
        with open(path) as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def agent_event(state, data, sid, agent_id):
    """A subagent's own record; the main session's record is left alone."""
    folder = os.path.join(AGENTS_DIR, sid)
    path = os.path.join(folder, str(agent_id).replace("/", "_") + ".json")
    event = data.get("hook_event_name")
    previous = read_json(path)
    now = time.time()
    if event == "SubagentStart":
        state = "thinking"
    elif event == "SubagentStop":
        state = "done"
    elif state not in ("working", "thinking", "needs"):
        return
    tool = data.get("tool_name") if state in ("working", "needs") else None
    agent_type = data.get("agent_type") or previous.get("type") or "agent"
    label = previous.get("label")
    if not label:
        # The main agent's Agent/Task call just before named this subagent: take the
        # oldest unclaimed description of the same type.
        main_path = os.path.join(STATUS_DIR, sid + ".json")
        main = read_json(main_path)
        pending = main.get("pending_agents") or []
        for i, p in enumerate(pending):
            if p.get("type") in (agent_type, None, "") or agent_type in ("", "agent"):
                label = p.get("description")
                pending.pop(i)
                main["pending_agents"] = pending
                write_json(STATUS_DIR, main_path, main)
                break
    if event == "PostToolUse" and data.get("tool_name") in EDIT_TOOLS:
        main_path = os.path.join(STATUS_DIR, sid + ".json")
        main = read_json(main_path)
        if main:
            main["files"] = changed_files(main.get("files"), data)
            write_json(STATUS_DIR, main_path, main)
    write_json(folder, path, {
        "agent": str(agent_id),
        "session": sid,
        "type": agent_type,
        "label": label or agent_type,
        "state": state,
        "tool": tool,
        "detail": tool_detail(tool, data.get("tool_input")) if tool else "",
        "since": previous.get("since", now) if previous.get("state") == state else now,
        "started": previous.get("started", now),
        "ended": now if state == "done" else None,
        "at": now,
    })


def find_task_id(response, fallback):
    """The id TaskCreate gave a new task: from its structured response, or "#N" in its text."""
    if isinstance(response, dict):
        for key in ("taskId", "id"):
            if response.get(key) not in (None, ""):
                return str(response[key])
        for value in response.values():
            found = find_task_id(value, None)
            if found:
                return found
    elif isinstance(response, str):
        m = re.search(r"#(\d+)", response) or re.search(r"\btask (\d+)\b", response, re.I)
        if m:
            return m.group(1)
    return fallback


def track_tasks(previous, data):
    """Claude's task list as {id: {"s": status, "t": text}}, for the "3 of 7" ring."""
    tasks = {k: dict(v) for k, v in (previous or {}).items() if isinstance(v, dict)}
    event = data.get("hook_event_name")
    tool = data.get("tool_name")
    inp = data.get("tool_input") or {}
    if event == "SessionStart" and data.get("source") in ("startup", "clear"):
        return {}
    if event == "UserPromptSubmit" and tasks and all(v.get("s") == "completed" for v in tasks.values()):
        return {}  # a finished list goes away with the next prompt
    if event != "PostToolUse" or not isinstance(inp, dict):
        return tasks
    if tool == "TodoWrite":
        todos = inp.get("todos") or []
        return {str(i): {"s": t.get("status"), "t": t.get("activeForm") or t.get("content") or ""} for i, t in enumerate(todos) if isinstance(t, dict)}
    if tool == "TaskCreate":
        if tasks and all(v.get("s") == "completed" for v in tasks.values()):
            tasks = {}  # a new list starts
        tid = find_task_id(data.get("tool_response"), str(len(tasks) + 1))
        tasks[tid] = {"s": "pending", "t": inp.get("activeForm") or inp.get("subject") or ""}
    elif tool == "TaskUpdate":
        tid = str(inp.get("taskId") or "")
        status = inp.get("status")
        if not tid:
            return tasks
        if status == "deleted":
            tasks.pop(tid, None)
        elif tid in tasks:
            if status:
                tasks[tid]["s"] = status
            if inp.get("activeForm"):
                tasks[tid]["t"] = inp["activeForm"]
        elif status:
            tasks[tid] = {"s": status, "t": inp.get("activeForm") or ""}
    return dict(list(tasks.items())[-30:])


def reaction(data, previous):
    """Cheer when a test run passes, wince when it fails; otherwise keep the last one."""
    event = data.get("hook_event_name")
    if data.get("tool_name") != "Bash" or event not in ("PostToolUse", "PostToolUseFailure"):
        return previous.get("react")
    command = str((data.get("tool_input") or {}).get("command") or "")
    if not TEST_RUN.search(command):
        return previous.get("react")
    if event == "PostToolUseFailure":
        if data.get("is_interrupt"):
            return previous.get("react")
        kind = "wince"
    else:
        out = data.get("tool_response") or {}
        text = (str(out.get("stdout", "")) + "\n" + str(out.get("stderr", ""))) if isinstance(out, dict) else str(out)
        kind = "wince" if FAILED_OUTPUT.search(text[-4000:]) else "cheer"
    return {"kind": kind, "at": time.time(), "what": tool_detail("Bash", data.get("tool_input"))}


def changed_files(previous, data):
    """The files Claude changed this turn, as {path: number of edits}; a new prompt starts over."""
    files = dict(previous or {})
    event = data.get("hook_event_name")
    if event == "UserPromptSubmit" or (event == "SessionStart" and data.get("source") in ("startup", "clear")):
        return {}
    inp = data.get("tool_input") or {}
    if event == "PostToolUse" and data.get("tool_name") in EDIT_TOOLS and isinstance(inp, dict):
        path = inp.get("file_path") or inp.get("notebook_path")
        if path:
            files[str(path)] = files.pop(str(path), 0) + 1  # most recent last
    return dict(list(files.items())[-60:])


def call_signature(data):
    inp = json.dumps(data.get("tool_input"), sort_keys=True, default=str)[:4000]
    return hashlib.sha1(f"{data.get('tool_name')}|{inp}".encode()).hexdigest()[:12]


def going_in_circles(previous, data, react):
    """Spot a stuck run: the same tool call several times in a row, or the same test failing
    run after run. Returns (recent call signatures, failing test count, loop or None)."""
    event = data.get("hook_event_name")
    recent = list(previous.get("recent") or [])
    fails = dict(previous.get("testfails") or {})
    loop = previous.get("loop")
    if event == "UserPromptSubmit" or (event == "SessionStart" and data.get("source") in ("startup", "clear")):
        return [], {}, None
    now = time.time()
    if event == "PreToolUse" and data.get("tool_name") not in ASKS_PERSON:
        recent = (recent + [call_signature(data)])[-LOOP_REPEATS:]
        if len(recent) == LOOP_REPEATS and len(set(recent)) == 1:
            if not (loop and loop.get("kind") == "repeat"):
                tool = data.get("tool_name")
                loop = {"kind": "repeat", "why": f"Same {tool} call {LOOP_REPEATS} times", "at": now}
        elif loop and loop.get("kind") == "repeat":
            loop = None
    # a test run just finished: count failures of the same command in a row
    if react and react is not previous.get("react") and react != previous.get("react"):
        cmd = hashlib.sha1(str(react.get("what", "")).encode()).hexdigest()[:12]
        if react.get("kind") == "wince":
            fails = {"cmd": cmd, "n": fails.get("n", 0) + 1 if fails.get("cmd") == cmd else 1}
            if fails["n"] >= LOOP_REPEATS:
                loop = {"kind": "tests", "why": f"Same test failed {fails['n']} times in a row", "at": now}
        else:
            fails = {}
            if loop and loop.get("kind") == "tests":
                loop = None
    return recent, fails, loop


def plain_text(text):
    text = re.sub(r"```.*?```", " ", text, flags=re.S)
    text = re.sub(r"!?\[([^\]]*)\]\([^)]*\)", r"\1", text)  # links keep their words
    text = re.sub(r"[*_`#>|]+", "", text)
    return " ".join(text.split())


def first_sentences(text, limit=160):
    """The opening of Claude's reply: its first sentence, or two when the first is very short."""
    text = plain_text(text)
    parts = re.split(r"(?<=[.!?])\s+", text)
    out = parts[0] if parts else ""
    if len(out) < 30 and len(parts) > 1:
        out += " " + parts[1]
    return out if len(out) <= limit else out[:limit - 1].rsplit(" ", 1)[0] + "…"


def last_reply(data):
    """Claude's final message of the turn: from the Stop input, or the end of the transcript."""
    text = data.get("last_assistant_message")
    if isinstance(text, str) and text.strip():
        return text
    path = data.get("transcript_path")
    if not path:
        return ""
    try:
        with open(path, "rb") as f:
            f.seek(0, 2)
            f.seek(max(0, f.tell() - 400_000))
            lines = f.read().decode("utf-8", "replace").splitlines()
    except OSError:
        return ""
    for line in reversed(lines):
        try:
            entry = json.loads(line)
        except ValueError:
            continue
        if entry.get("type") != "assistant" or entry.get("isSidechain"):
            continue
        content = (entry.get("message") or {}).get("content")
        if isinstance(content, str) and content.strip():
            return content
        texts = [c.get("text", "") for c in content or [] if isinstance(c, dict) and c.get("type") == "text"]
        if any(t.strip() for t in texts):
            return "\n".join(texts)
    return ""


def question_of(inp):
    """AskUserQuestion's first question and its option labels, for the bubble."""
    qs = (inp or {}).get("questions") if isinstance(inp, dict) else None
    if not qs or not isinstance(qs, list) or not isinstance(qs[0], dict):
        return None
    q = qs[0]
    opts = [str(o.get("label", ""))[:40] for o in q.get("options") or [] if isinstance(o, dict)][:4]
    return {"q": " ".join(str(q.get("question", "")).split())[:160], "opts": opts, "more": len(qs) - 1}


def wait_for_pet(data, sid, agent=None):
    """Offer this permission on the pet and wait for Allow / Deny there.

    The terminal shows its own dialog at the same time; when the person answers there,
    Claude moves on and this gives up without a word.
    """
    mode = read_json(APPROVE_FILE).get("mode", "all")
    tool = data.get("tool_name") or ""
    inp = data.get("tool_input") or {}
    question = None
    if tool == "AskUserQuestion":
        # One single-choice question can be answered on the pet: the answer goes back as
        # updatedInput.answers (tested: Claude takes it and the terminal dialog closes).
        qs = inp.get("questions") if isinstance(inp, dict) else None
        if mode == "off" or not qs or len(qs) != 1 or qs[0].get("multiSelect"):
            return
        question = question_of(inp)
    elif tool in ASKS_PERSON:
        return  # a plan needs reading in the terminal; allow alone is not an answer
    elif mode == "off" or (mode == "bash" and tool != "Bash"):
        return
    full = ""
    if isinstance(inp, dict):
        full = inp.get("command") or inp.get("file_path") or inp.get("url") or inp.get("pattern") or ""
        if not full:
            full = json.dumps(inp)[:300]
    ask_id = sid + "-" + uuid.uuid4().hex[:10]
    ask_path = os.path.join(ASK_DIR, ask_id + ".json")
    answer_path = os.path.join(ANSWER_DIR, ask_id + ".json")
    pid = claude_pid()
    started = time.time()
    write_json(ASK_DIR, ask_path, {
        "id": ask_id, "session": sid, "tool": tool, "detail": tool_detail(tool, inp),
        "full": " ".join(str(full).split())[:400], "agent": agent, "question": question, "at": started, "hook_pid": os.getpid(), "pid": pid,
    })
    registry = os.path.join(REGISTRY_DIR, f"{pid}.json") if pid else None
    status_path = os.path.join(STATUS_DIR, sid + ".json")
    seen_waiting = False
    try:
        while time.time() - started < ASK_WAIT:
            answer = read_json(answer_path)
            if question and answer.get("answer") in question["opts"]:
                updated = dict(inp)
                updated["answers"] = {inp["questions"][0]["question"]: answer["answer"]}
                print(json.dumps({"hookSpecificOutput": {"hookEventName": "PermissionRequest",
                                                         "decision": {"behavior": "allow", "updatedInput": updated}}}))
                return
            if answer.get("behavior") in ("allow", "deny"):
                decision = {"behavior": answer["behavior"]}
                if answer["behavior"] == "deny":
                    decision["message"] = "The person denied this from the desktop pet."
                print(json.dumps({"hookSpecificOutput": {"hookEventName": "PermissionRequest", "decision": decision}}))
                return
            if pid and not os.path.exists(f"/proc/{pid}"):
                return
            status = read_json(registry).get("status") if registry else None
            if status == "waiting":
                seen_waiting = True
            elif seen_waiting and status:
                return  # answered in the terminal
            rec = read_json(status_path)
            if rec.get("at", 0) > started + 0.5 and rec.get("event") not in ("PermissionRequest", "Notification"):
                return  # the session moved on
            time.sleep(0.25)
    finally:
        for f in (ask_path, answer_path):
            try:
                os.remove(f)
            except OSError:
                pass


def main():
    state = sys.argv[1] if len(sys.argv) > 1 else "idle"
    data = json.load(sys.stdin)
    sid = str(data.get("session_id") or "unknown").replace("/", "_")
    os.makedirs(STATUS_DIR, exist_ok=True)
    path = os.path.join(STATUS_DIR, sid + ".json")

    if state == "gone":
        try:
            os.remove(path)
        except FileNotFoundError:
            pass
        shutil.rmtree(os.path.join(AGENTS_DIR, sid), ignore_errors=True)
        return

    agent_id = data.get("agent_id")
    if agent_id or data.get("hook_event_name") in ("SubagentStart", "SubagentStop"):
        agent_event(state, data, sid, agent_id or "unknown")
        if data.get("hook_event_name") == "PermissionRequest":
            label = read_json(os.path.join(AGENTS_DIR, sid, str(agent_id).replace("/", "_") + ".json")).get("label")
            wait_for_pet(data, sid, agent=label or data.get("agent_type") or "subagent")
        return

    tool = data.get("tool_name")
    detail = tool_detail(tool, data.get("tool_input")) if tool else ""
    if state == "working" and tool in ASKS_PERSON:
        state, detail = "needs", ASKS_PERSON[tool]
    if state != "working" and state != "needs":
        tool, detail = None, ""
    if state == "needs" and not tool:
        detail = data.get("message") or "waiting for you"

    previous = read_json(path)

    now = time.time()
    # Keep the folder the session started in, so the pet's name and colour stay put.
    cwd = previous.get("cwd") or data.get("cwd") or ""
    record = {
        "session": sid,
        "state": state,
        "project": os.path.basename(cwd.rstrip("/")) or "claude",
        "cwd": cwd,
        "tool": tool,
        "detail": detail,
        "event": data.get("hook_event_name"),
        "pid": claude_pid() or previous.get("pid"),
        "since": previous.get("since", now) if previous.get("state") == state else now,
        "at": now,
        "pending_agents": previous.get("pending_agents") or [],
        "tasks": track_tasks(previous.get("tasks"), data),
        "react": reaction(data, previous),
        "files": changed_files(previous.get("files"), data),
        "summary": previous.get("summary"),
        "question": question_of(data.get("tool_input")) if state == "needs" and tool == "AskUserQuestion" else None,
    }
    record["recent"], record["testfails"], record["loop"] = going_in_circles(previous, data, record["react"])
    event = data.get("hook_event_name")
    if event == "Stop":
        record["summary"] = first_sentences(last_reply(data)) or None
    elif event in ("UserPromptSubmit", "SessionStart"):
        record["summary"] = None
    if data.get("hook_event_name") == "PreToolUse" and tool in AGENT_TOOLS:
        inp = data.get("tool_input") or {}
        record["pending_agents"] = (record["pending_agents"] + [{
            "type": inp.get("subagent_type") or "general-purpose",
            "description": " ".join(str(inp.get("description") or "").split())[:60],
            "at": now,
        }])[-8:]
    write_json(STATUS_DIR, path, record)
    if data.get("hook_event_name") == "PermissionRequest":
        wait_for_pet(data, sid)


def on_term(*_):
    raise SystemExit(0)  # so the ask file is removed if Claude Code stops the hook


if __name__ == "__main__":
    signal.signal(signal.SIGTERM, on_term)
    try:
        main()
    except Exception:  # never let the pets break a Claude session
        pass
    sys.exit(0)
