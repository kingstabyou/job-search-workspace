#!/usr/bin/env python3
"""The resume divergence register (05-upskilling/), written only through this tool.

Opt-in. A siloed skill is a skill one application's resume lists, at the candidate's explicit
request, that the career facts don't support: added to get past a keyword filter for that one
application, and tracked here as a to-do list for making it real. The method and its limits:
framework/siloed-skills.md. The mode is off unless 01-career-facts/targets.md sets
"Siloed skills" to "on"; `add` refuses otherwise, and needs the candidate's own words asking for it.

A siloed skill goes in skills lines only: never a bullet, headline, cover letter or form answer,
never the master resume, the fact ledger, the knowledge base or skills.md. `check` enforces the
resume part mechanically. A row closes only through real work: `real` needs a confirmed ledger
fact, after which the skill is claimable everywhere.

Files (all personal, git-ignored):
  05-upskilling/divergence.csv          one row per (skill, application)
  05-upskilling/resume-divergence.md    generated view after every change; don't edit it by hand

Usage (from the workspace root; python3 on macOS/Linux):
  python tools/divergence.py add --skill TEXT --app SLUG --where "Skills: Cloud" --quote "<the candidate's request>"
                                 [--basis TEXT] [--gap G-07] [--risk TEXT] [--prep TEXT]
  python tools/divergence.py sent --app SLUG [--date YYYY-MM-DD]
  python tools/divergence.py withdraw D-03 --reason TEXT
  python tools/divergence.py real --skill TEXT --fact F-031
  python tools/divergence.py list [--app SLUG] [--status active|sent|withdrawn|real|all]
  python tools/divergence.py check [--app SLUG]       every application with rows, then the master
  python tools/divergence.py render

Every command prints JSON. --dir, --ledger, --targets, --apps, --master and --today override the defaults (tests).

Rules:
  * IDs are never reused or renumbered. One row per skill and application; adding it again is a no-op.
  * `sent` marks every active row of the application: the interviewer has now read those skills.
  * `withdraw` is for a row taken off the resume before it was sent; a sent row stays on record.
  * `real` needs a fact ID whose ledger entry has status `confirmed`, and closes every open row of that skill.
"""
import argparse
import csv
import json
import re
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import resume_check as rc  # noqa: E402
from gaps import ledger_status, read_csv, write_csv  # noqa: E402

ROOT = rc.ROOT
DIR = ROOT / "05-upskilling"
LEDGER = ROOT / "01-career-facts" / "fact-ledger.md"
TARGETS = ROOT / "01-career-facts" / "targets.md"
COLS = ["id", "skill", "app", "where", "basis", "gap_id", "risk", "prep", "quote", "status", "added", "sent_on",
        "closed_on", "fact_id", "notes"]
STATUSES = ("active", "sent", "withdrawn", "real")
ROW_ID = re.compile(r"^D-(\d+)$")


class DivergenceError(Exception):
    pass


def mode_on(targets: Path) -> bool:
    """targets.md has a table row `| Siloed skills ... | on |`."""
    if not targets.is_file():
        return False
    for line in targets.read_text(encoding="utf-8", errors="replace").splitlines():
        cells = [c.strip().lower() for c in line.strip().strip("|").split("|")]
        if len(cells) >= 2 and cells[0].startswith("siloed skills"):
            return cells[1].startswith("on")
    return False


def next_id(rows: list[dict]) -> str:
    nums = [int(m.group(1)) for r in rows if (m := ROW_ID.match(r["id"]))]
    return f"D-{(max(nums) + 1 if nums else 1):02d}"


def find(rows: list[dict], row_id: str) -> dict:
    for r in rows:
        if r["id"] == row_id.strip().upper():
            return r
    raise DivergenceError(f"no row {row_id}")


def same(a: str, b: str) -> bool:
    return a.strip().casefold() == b.strip().casefold()


def places(tex: Path, skill: str) -> dict:
    """Where a skill appears on a Modern Deedy resume: skills lines, bullets, sub-headings, headline."""
    doc = rc.parse_tex(tex)
    rx = rc.term_regex(skill)
    hits = {"skills": [k for k, v in doc["skills"].items() if any(rx.search(x) for x in v)], "bullets": [], "headings": [],
            "headline": bool(doc.get("headline") and rx.search(doc["headline"]))}
    for role in doc["roles"]:
        for g in role["groups"]:
            if g["heading"] and rx.search(g["heading"]):
                hits["headings"].append(g["heading"])
            hits["bullets"] += [b for b in g["bullets"] if rx.search(b)]
    return hits


def check(rows: list[dict], apps: Path, master: Path, app: str | None) -> list[dict]:
    findings = []
    open_rows = [r for r in rows if r["status"] in ("active", "sent")]
    for slug in sorted({r["app"] for r in open_rows if not app or r["app"] == app}):
        tex = apps / slug / "resume.tex"
        if not tex.is_file():
            findings.append({"app": slug, "problem": f"{tex} not found"})
            continue
        for r in [x for x in open_rows if x["app"] == slug]:
            hit = places(tex, r["skill"])
            for where in ("bullets", "headings"):
                for text in hit[where]:
                    findings.append({"app": slug, "id": r["id"], "skill": r["skill"], "problem": f"in {where[:-1]}: {text[:90]}"})
            if hit["headline"]:
                findings.append({"app": slug, "id": r["id"], "skill": r["skill"], "problem": "in the headline"})
            if not hit["skills"] and r["status"] == "active":
                findings.append({"app": slug, "id": r["id"], "skill": r["skill"],
                                 "problem": "registered but not on the resume: withdraw the row if it was taken off"})
    master_tex = master / "resume.tex"
    if not app and master_tex.is_file():
        real = {r["skill"].casefold() for r in rows if r["status"] == "real"}
        for skill in sorted({r["skill"] for r in open_rows if r["skill"].casefold() not in real}, key=str.casefold):
            hit = places(master_tex, skill)
            if hit["skills"] or hit["bullets"] or hit["headings"] or hit["headline"]:
                findings.append({"app": "master", "skill": skill, "problem": "a siloed skill is on the master resume"})
    return findings


def render(directory: Path, rows: list[dict], today: date) -> Path:
    cell = lambda v: str(v or "").replace("|", "\\|").replace("\n", " ")
    open_rows = sorted((r for r in rows if r["status"] in ("active", "sent")), key=lambda r: (r["skill"].casefold(), r["app"]))
    skills = {}
    for r in open_rows:
        skills.setdefault(r["skill"].casefold(), []).append(r)
    out = [
        "# Resume divergence register",
        "",
        f"Generated by `tools/divergence.py` on {today.isoformat()} from `divergence.csv`; change it through the tool, not by hand.",
        "",
        "Skills an application resume lists, at the candidate's request, that the career facts don't support "
        "(`framework/siloed-skills.md`). Skills lines only; never a bullet, the master, the fact ledger or skills.md. "
        "Each row is a to-do: it closes only when real work is a confirmed ledger fact (`divergence.py real`).",
        "",
        "## Open rows",
        "",
        "| ID | Skill | Application | Where on the page | The candidate's basis | Gap | Interview risk | Before an interview | Status |",
        "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ]
    out += [f"| {r['id']} | {cell(r['skill'])} | {r['app']} | {cell(r['where'])} | {cell(r['basis']) or 'none given'} | "
            f"{r['gap_id']} | {cell(r['risk'])} | {cell(r['prep'])} | {r['status']}{' ' + r['sent_on'] if r['sent_on'] else ''} |"
            for r in open_rows] or ["| | none | | | | | | | |"]
    out += ["", "## Projects that close the most", "", "Skills by how many applications carry them; sent ones first, since an interviewer has read them.", "",
            "| Skill | Applications | Sent | Gap |", "| --- | --- | --- | --- |"]
    ranked = sorted(skills.values(), key=lambda rs: (-sum(r["status"] == "sent" for r in rs), -len(rs), rs[0]["skill"].casefold()))
    out += [f"| {cell(rs[0]['skill'])} | {len(rs)} | {sum(r['status'] == 'sent' for r in rs)} | "
            f"{', '.join(sorted({r['gap_id'] for r in rs if r['gap_id']}))} |" for rs in ranked] or ["| | | | |"]
    closed = [r for r in rows if r["status"] in ("withdrawn", "real")]
    if closed:
        out += ["", "## Closed", "", "| ID | Skill | Application | Status | Fact or reason | On |", "| --- | --- | --- | --- | --- | --- |"]
        out += [f"| {r['id']} | {cell(r['skill'])} | {r['app']} | {r['status']} | {r['fact_id'] or cell(r['notes'])} | {r['closed_on']} |" for r in closed]
    path = directory / "resume-divergence.md"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("\n".join(out) + "\n", encoding="utf-8")
    return path


def main() -> int:
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")
        except AttributeError:
            pass
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--dir", default=str(DIR))
    ap.add_argument("--ledger", default=str(LEDGER))
    ap.add_argument("--targets", default=str(TARGETS))
    ap.add_argument("--apps", default=str(rc.APPS))
    ap.add_argument("--master", default=str(rc.MASTER))
    ap.add_argument("--today")
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("add")
    for flag in ("--skill", "--app", "--where", "--quote"):
        s.add_argument(flag, required=True)
    for flag in ("--basis", "--gap", "--risk", "--prep"):
        s.add_argument(flag)
    s = sub.add_parser("sent")
    s.add_argument("--app", required=True)
    s.add_argument("--date")
    s = sub.add_parser("withdraw")
    s.add_argument("id")
    s.add_argument("--reason", required=True)
    s = sub.add_parser("real")
    s.add_argument("--skill", required=True)
    s.add_argument("--fact", required=True)
    s = sub.add_parser("list")
    s.add_argument("--app")
    s.add_argument("--status", choices=STATUSES + ("all",), default="all")
    s = sub.add_parser("check")
    s.add_argument("--app")
    sub.add_parser("render")
    a = ap.parse_args()

    today = date.fromisoformat(a.today) if a.today else date.today()
    if getattr(a, "date", None) and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", a.date):
        print(json.dumps({"error": f"dates are YYYY-MM-DD, got '{a.date}'"}), file=sys.stderr)
        return 1
    directory = Path(a.dir)
    path = directory / "divergence.csv"
    rows = read_csv(path, COLS)
    result = {}
    try:
        if a.cmd == "list":
            sel = [r for r in rows if (a.status == "all" or r["status"] == a.status) and (not a.app or r["app"] == a.app)]
            print(json.dumps({"rows": [{k: v for k, v in r.items() if v} for r in sel]}, indent=1, ensure_ascii=False))
            return 0
        if a.cmd == "check":
            findings = check(rows, Path(a.apps), Path(a.master), a.app)
            print(json.dumps({"ok": not findings, "findings": findings}, indent=1, ensure_ascii=False))
            return 0 if not findings else 2
        if a.cmd == "add":
            if not mode_on(Path(a.targets)):
                raise DivergenceError("siloed skills are off: the candidate turns them on in targets.md "
                                      "(`| Siloed skills | on |`) after reading framework/siloed-skills.md")
            if not a.quote.strip():
                raise DivergenceError("--quote needs the candidate's own words asking for this skill on this application")
            if not (Path(a.apps) / a.app).is_dir():
                raise DivergenceError(f"no application folder {a.app}")
            dupe = next((r for r in rows if same(r["skill"], a.skill) and r["app"] == a.app and r["status"] in ("active", "sent")), None)
            if dupe:
                print(json.dumps({"action": "exists", "row": dupe["id"]}, indent=1))
                return 0
            if any(same(r["skill"], a.skill) and r["status"] == "real" for r in rows):
                raise DivergenceError(f"{a.skill} is already backed by a confirmed fact: it's claimable, not siloed")
            r = {c: "" for c in COLS}
            r.update(id=next_id(rows), skill=a.skill.strip(), app=a.app.strip(), where=a.where.strip(), basis=(a.basis or "").strip(),
                     gap_id=(a.gap or "").strip().upper(), risk=(a.risk or "").strip(), prep=(a.prep or "").strip(),
                     quote=a.quote.strip(), status="active", added=today.isoformat())
            rows.append(r)
            result = {"action": "added", "row": r["id"], "elsewhere": sorted({x["app"] for x in rows if same(x["skill"], a.skill) and x["app"] != a.app})}
        elif a.cmd == "sent":
            hit = [r for r in rows if r["app"] == a.app and r["status"] == "active"]
            for r in hit:
                r.update(status="sent", sent_on=a.date or today.isoformat())
            result = {"action": "sent", "app": a.app, "rows": [r["id"] for r in hit]}
        elif a.cmd == "withdraw":
            r = find(rows, a.id)
            if r["status"] != "active":
                raise DivergenceError(f"{r['id']} is {r['status']}: only a row not yet sent can be withdrawn")
            r.update(status="withdrawn", closed_on=today.isoformat(), notes=a.reason.strip())
            result = {"action": "withdrawn", "row": r["id"]}
        elif a.cmd == "real":
            fact = a.fact.strip().upper()
            status = ledger_status(Path(a.ledger), fact)
            if status is None:
                raise DivergenceError(f"{fact} is not in {a.ledger}: record the work there first (status confirmed, the candidate's words)")
            if status != "confirmed":
                raise DivergenceError(f"{fact} is '{status}' in the ledger; a siloed skill becomes real only on a confirmed fact")
            hit = [r for r in rows if same(r["skill"], a.skill) and r["status"] in ("active", "sent")]
            if not hit:
                raise DivergenceError(f"no open rows for {a.skill}")
            for r in hit:
                r.update(status="real", closed_on=today.isoformat(), fact_id=fact)
            result = {"action": "real", "skill": a.skill, "rows": [r["id"] for r in hit], "fact": fact}
    except DivergenceError as e:
        print(json.dumps({"error": str(e)}), file=sys.stderr)
        return 1
    if a.cmd != "render":
        write_csv(path, COLS, rows)
    result["view"] = str(render(directory, rows, today))
    print(json.dumps(result, indent=1, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
