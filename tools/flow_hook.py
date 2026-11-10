#!/usr/bin/env python3
"""Claude Code hook: keeps the resume pipeline from stopping halfway (framework/system-flow.md, "Enforcement").

Wired in .claude/settings.json for two events:

  PostToolUse (Bash|PowerShell|Edit|Write)
      Notes which application (or the master) the session touched: a build, checker, pipeline or screen_sim
      command, or an edit to a file under 03-applications/<app>/ or 02-resume/. After a build or checker
      command it adds `pipeline.py next` to the model's context, so the next steps arrive with the result.
  Stop
      For each application touched in this session, if draft-phase steps are still missing or stale, blocks the
      stop once with the list. It blocks again only if the state changes (new PDF, different list), and never
      when stop_hook_active is set, so it can't loop. The model either finishes the steps or tells the candidate
      in one line what is left; a step the candidate skips goes in flow-waivers.md.

State: build/flow-state/<session>.json (git-ignored). Any error exits 0 silently: a broken hook must never block work.
"""

import json
import re
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
STATE_DIR = ROOT / "build" / "flow-state"

APP_RE = r"([a-z0-9][a-z0-9.\-]*_[a-z0-9][a-z0-9_.\-]*)"
RUN_RE = re.compile(r"(build_resume\.py|make_track\.py|resume_check\.py|pipeline\.py\s+run|screen_sim\.py)", re.I)
WRITE_RE = re.compile(r"(>|\b(cp|mv|tee|Copy-Item|Move-Item|Set-Content|Out-File|Add-Content)\b|sed\s+-i)", re.I)
MASTER_RUN = re.compile(r"build_resume\.py\s*($|[;&|]|--template)|make_track\.py|resume_check\.py\s*($|[;&|]|--(out|json|track))"
                        r"|pipeline\.py\s+run\s+master", re.I)


def load(sid: str) -> dict:
    try:
        return json.loads((STATE_DIR / f"{sid}.json").read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {"apps": {}, "blocked": {}, "hinted": []}


def save(sid: str, st: dict) -> None:
    STATE_DIR.mkdir(parents=True, exist_ok=True)
    (STATE_DIR / f"{sid}.json").write_text(json.dumps(st, indent=1), encoding="utf-8")


def known_apps() -> set[str]:
    d = ROOT / "03-applications"
    return {p.name for p in d.iterdir() if p.is_dir()} if d.exists() else set()


def targets_from_command(cmd: str) -> tuple[set[str], bool]:
    """Apps a shell command worked on, and whether it was a build/check/screen run."""
    found = set()
    apps = known_apps()
    if "<<" in cmd or "python -c" in cmd:  # inline scripts mention tools in strings; they aren't runs
        return found, False
    run = bool(RUN_RE.search(cmd))
    if run or WRITE_RE.search(cmd):  # reading a folder isn't working on it
        for m in re.finditer(r"03-applications[\\/]+" + APP_RE, cmd, re.I):
            found.add(m.group(1))
    if run:
        for tok in re.findall(APP_RE, cmd, re.I):
            if tok in apps:
                found.add(tok)
        if not found and MASTER_RUN.search(cmd):
            found.add("master")
    return {f for f in found if f == "master" or f in apps}, run


def target_from_path(path: str) -> str | None:
    p = path.replace("\\", "/")
    m = re.search(r"03-applications/" + APP_RE + r"/", p, re.I)
    if m and m.group(1) in known_apps():
        return m.group(1)
    if re.search(r"02-resume/(resume\.tex|tracks\.toml)$", p, re.I):
        return "master"
    return None


def steps_left(target: str):
    import pipeline  # tools/pipeline.py
    if target == "master":
        steps = pipeline.master_steps()
        return steps, pipeline.left(steps, ("master",)), pipeline.mtime(pipeline.MASTER / pipeline.PDF)
    steps = pipeline.app_steps(target)
    return steps, pipeline.left(steps), pipeline.mtime(pipeline.APPS / target / pipeline.PDF)


def next_text(target: str, limit: int = 8) -> str:
    _, now, _ = steps_left(target)
    if not now:
        return f"{target}: every draft-phase step is done."
    lines = [f"{target}: {len(now)} required step(s) left (framework/system-flow.md; python tools/pipeline.py next {target}):"]
    for i, s in enumerate(now[:limit], 1):
        lines.append(f"  {i}. [{s['id']}] {s['name']} ({s['state'].lower()}): {s['todo']}")
    return "\n".join(lines)


def post_tool(ev: dict) -> None:
    sid = ev.get("session_id") or "default"
    tool, ti = ev.get("tool_name", ""), ev.get("tool_input") or {}
    if tool in ("Bash", "PowerShell"):
        targets, run = targets_from_command(ti.get("command", ""))
    else:
        t = target_from_path(ti.get("file_path", ""))
        targets, run = ({t} if t else set()), False
    if not targets:
        return
    st = load(sid)
    for t in targets:
        st["apps"][t] = time.time()
    msg = []
    if run:
        msg = [next_text(t) for t in sorted(targets)]
    else:
        for t in sorted(targets):
            if t not in st["hinted"] and re.search(r"resume\.tex$", ti.get("file_path", ""), re.I):
                st["hinted"].append(t)
                msg.append(f"Resume for {t} edited. When the edits are done: python tools/pipeline.py run {t} "
                           "(build, checker, screening), then finish what pipeline.py next lists.")
    save(sid, st)
    if msg:
        print(json.dumps({"hookSpecificOutput": {"hookEventName": "PostToolUse", "additionalContext": "\n".join(msg)}}))


def stop(ev: dict) -> None:
    if ev.get("stop_hook_active"):
        return
    sid = ev.get("session_id") or "default"
    st = load(sid)
    if not st["apps"]:
        return
    out, changed = [], False
    for t in sorted(st["apps"]):
        if t != "master" and not (ROOT / "03-applications" / t).is_dir():
            continue
        _, now, t_pdf = steps_left(t)
        sig = f"{int(t_pdf)}|{','.join(s['id'] + ':' + s['state'] for s in now)}"
        if not now or st["blocked"].get(t) == sig:
            continue
        st["blocked"][t] = sig
        changed = True
        out.append(next_text(t))
    if changed:
        save(sid, st)
    if out:
        reason = ("Required pipeline steps are still open for what this session worked on:\n" + "\n".join(out) +
                  "\nDo them now if they belong to the current task (pipeline.py run does the mechanical ones). If the "
                  "candidate is busy with something else, or a step can't be done yet, tell them in one line what's "
                  "left and stop; a step the candidate decides to skip goes in 03-applications/<app>/flow-waivers.md as "
                  "'- <step id>: reason (candidate, date)'. This reminder won't repeat until the state changes.")
        print(json.dumps({"decision": "block", "reason": reason}))


def main() -> int:
    try:
        sys.stdout.reconfigure(encoding="utf-8")
        ev = json.loads(sys.stdin.read() or "{}")
        name = ev.get("hook_event_name", "")
        if name == "PostToolUse":
            post_tool(ev)
        elif name == "Stop":
            stop(ev)
    except Exception:  # noqa: BLE001 - a hook must never break the session
        pass
    return 0


if __name__ == "__main__":
    sys.exit(main())
