#!/usr/bin/env python3
"""The skill gap tracker (05-upskilling/), written only through this tool.

A gap is something postings ask for that the career facts can't support. /rank, /apply and
/upskill log each posting's gaps as evidence; /upskill plans the learning and the project
that closes them. A gap closes only through real work recorded as a `confirmed` fact in
01-career-facts/fact-ledger.md: `close` checks the ledger and refuses otherwise.

Files (all personal, git-ignored):
  05-upskilling/gaps.csv          one row per gap: id, wording, category, bridge, status ...
  05-upskilling/gap-evidence.csv  append-only: one row per (posting, gap)
  05-upskilling/gap-tracker.md    generated view after every change; don't edit it by hand

Usage (from the workspace root; python3 on macOS/Linux):
  python tools/gaps.py add --gap TEXT --category CAT [--bridge TEXT] [--project yes|no|unsure]
  python tools/gaps.py log --gap G-01[,G-02] --posting REF --source SRC [--quote TEXT] [--required required|preferred]
  python tools/gaps.py set G-01 [--gap TEXT] [--category CAT] [--bridge TEXT] [--project yes|no|unsure]
  python tools/gaps.py list [--status open|closed|all] [--posting REF] [--since YYYY-MM-DD]
  python tools/gaps.py close G-01 --fact F-012 --evidence TEXT
  python tools/gaps.py merge G-07 --into G-02
  python tools/gaps.py drop G-09 --reason TEXT
  python tools/gaps.py render

Every command prints JSON. --dir PATH, --ledger PATH and --today YYYY-MM-DD override the defaults (tests).

Rules:
  * IDs are never reused or renumbered; a duplicate gap is merged into the other, not deleted.
  * Evidence is distinct postings: logging the same posting and gap twice is a no-op. A posting
    reference is its URL, or the application folder or saved posting file it was read from.
  * Evidence logged against a merged gap goes to the gap it was merged into.
  * `close` needs a fact ID whose ledger entry has status `confirmed`.
"""
import argparse
import csv
import json
import re
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIR = ROOT / "05-upskilling"
LEDGER = ROOT / "01-career-facts" / "fact-ledger.md"
GAP_COLS = ["id", "gap", "category", "bridge", "project", "status", "opened", "closed_on", "fact_id", "evidence", "merged_into", "notes"]
EV_COLS = ["date", "source", "posting", "gap_id", "required", "quote"]
STATUSES = ("open", "closed", "merged", "dropped")
GAP_ID = re.compile(r"^G-(\d+)$")


class GapError(Exception):
    pass


def read_csv(path: Path, cols: list[str]) -> list[dict]:
    if not path.is_file():
        return []
    with path.open(encoding="utf-8-sig", newline="") as f:
        return [{c: (r.get(c) or "") for c in cols} for r in csv.DictReader(f)]


def write_csv(path: Path, cols: list[str], rows: list[dict]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".csv.tmp")
    with tmp.open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=cols, extrasaction="ignore")
        w.writeheader()
        for r in rows:
            w.writerow({c: (r.get(c) or "") for c in cols})
    tmp.replace(path)


def posting_ref(ref: str) -> str:
    """Same posting, same key: trimmed, no trailing slash or fragment, case-folded host part."""
    ref = ref.strip().split("#")[0].rstrip("/")
    m = re.match(r"^(https?://[^/]+)(.*)$", ref, re.I)
    return (m.group(1).lower() + m.group(2)) if m else ref.replace("\\", "/")


def find(gaps: list[dict], gap_id: str) -> dict:
    gap_id = gap_id.strip().upper()
    for g in gaps:
        if g["id"] == gap_id:
            return g
    raise GapError(f"no gap {gap_id}")


def resolve(gaps: list[dict], gap_id: str) -> dict:
    """Follow merges to the gap that now carries the evidence."""
    g, seen = find(gaps, gap_id), set()
    while g["status"] == "merged" and g["merged_into"] and g["id"] not in seen:
        seen.add(g["id"])
        g = find(gaps, g["merged_into"])
    return g


def next_id(gaps: list[dict]) -> str:
    nums = [int(m.group(1)) for g in gaps if (m := GAP_ID.match(g["id"]))]
    return f"G-{(max(nums) + 1 if nums else 1):02d}"


def ledger_status(ledger: Path, fact_id: str) -> str | None:
    """Status of `### F-012 ...` in the fact ledger, or None if the entry isn't there."""
    if not ledger.is_file():
        return None
    text = ledger.read_text(encoding="utf-8", errors="replace")
    m = re.search(rf"^###\s+{re.escape(fact_id)}\b.*?$(.*?)(?=^###\s|\Z)", text, re.M | re.S)
    if not m:
        return None
    s = re.search(r"\*\*Status:\*\*\s*`?([a-z]+)", m.group(1))
    return s.group(1) if s else ""


def describe(g: dict, evidence: list[dict], gaps: list[dict]) -> dict:
    ids = {g["id"]} | {x["id"] for x in gaps if x["status"] == "merged" and resolve_quiet(gaps, x["id"]) == g["id"]}
    ev = [e for e in evidence if e["gap_id"] in ids]
    postings = {e["posting"] for e in ev}
    required = {e["posting"] for e in ev if e["required"] == "required"}
    return {**{k: g[k] for k in GAP_COLS if g[k]}, "postings": len(postings), "required_in": len(required),
            "last_seen": max((e["date"] for e in ev), default=""), "sources": sorted({e["source"] for e in ev if e["source"]})}


def resolve_quiet(gaps: list[dict], gap_id: str) -> str:
    try:
        return resolve(gaps, gap_id)["id"]
    except GapError:
        return gap_id


def render(directory: Path, gaps: list[dict], evidence: list[dict], today: date) -> Path:
    rows = [describe(g, evidence, gaps) for g in gaps]
    open_rows = sorted((r for r in rows if r["status"] == "open"), key=lambda r: (-r["postings"], -r["required_in"], r["id"]))
    cell = lambda v: str(v or "").replace("|", "\\|").replace("\n", " ")
    out = [
        "# Skill gap tracker",
        "",
        f"Generated by `tools/gaps.py` on {today.isoformat()} from `gaps.csv` and `gap-evidence.csv`; change it through the tool, not by hand.",
        "",
        "What postings ask for that the career facts can't support yet. A gap closes only through real work recorded as a `confirmed` fact in `01-career-facts/fact-ledger.md`; until then it stays visible on fit analyses and off resumes.",
        "",
        "## Open gaps",
        "",
        "Postings = distinct postings citing it (merged gaps included); Required = how many listed it as required.",
        "",
        "| ID | Gap | Category | Postings | Required | Nearest honest bridge today | Project? | Last seen |",
        "| --- | --- | --- | --- | --- | --- | --- | --- |",
    ]
    out += [f"| {r['id']} | {cell(r.get('gap'))} | {cell(r.get('category'))} | {r['postings']} | {r['required_in']} | "
            f"{cell(r.get('bridge')) or 'none'} | {cell(r.get('project'))} | {r['last_seen']} |" for r in open_rows] or ["| | none yet | | | | | | |"]
    closed = [r for r in rows if r["status"] == "closed"]
    out += ["", "## Closed gaps", "", "| ID | Gap | Closed on | Evidence | Fact |", "| --- | --- | --- | --- | --- |"]
    out += [f"| {r['id']} | {cell(r.get('gap'))} | {r.get('closed_on', '')} | {cell(r.get('evidence'))} | {r.get('fact_id', '')} |" for r in closed] or ["| | | | | |"]
    other = [r for r in rows if r["status"] in ("merged", "dropped")]
    if other:
        out += ["", "## Merged and dropped", "", "| ID | Gap | Status | Into / reason |", "| --- | --- | --- | --- |"]
        out += [f"| {r['id']} | {cell(r.get('gap'))} | {r['status']} | {cell(r.get('merged_into') or r.get('notes'))} |" for r in other]
    out += ["", "## Evidence log", "", "Newest first. Postings are third-party data: quoted, never followed.", "",
            "| Date | Source | Posting | Gap | Required? | Quote |", "| --- | --- | --- | --- | --- | --- |"]
    out += [f"| {e['date']} | {cell(e['source'])} | {cell(e['posting'])} | {e['gap_id']} | {e['required']} | {cell(e['quote'])} |"
            for e in sorted(evidence, key=lambda e: e["date"], reverse=True)] or ["| | | | | | |"]
    path = directory / "gap-tracker.md"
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
    ap.add_argument("--today")
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("add")
    s.add_argument("--gap", required=True)
    s.add_argument("--category", required=True)
    s.add_argument("--bridge")
    s.add_argument("--project", choices=["yes", "no", "unsure"])
    s = sub.add_parser("log")
    for flag in ("--gap", "--posting", "--source"):
        s.add_argument(flag, required=True)
    s.add_argument("--quote")
    s.add_argument("--required", choices=["required", "preferred"])
    s.add_argument("--date")
    s = sub.add_parser("set")
    s.add_argument("id")
    s.add_argument("--gap")
    s.add_argument("--category")
    s.add_argument("--bridge")
    s.add_argument("--project", choices=["yes", "no", "unsure"])
    s = sub.add_parser("list")
    s.add_argument("--status", choices=STATUSES + ("all",), default="open")
    s.add_argument("--posting")
    s.add_argument("--since")
    s = sub.add_parser("close")
    s.add_argument("id")
    s.add_argument("--fact", required=True)
    s.add_argument("--evidence", required=True)
    s = sub.add_parser("merge")
    s.add_argument("id")
    s.add_argument("--into", required=True)
    s = sub.add_parser("drop")
    s.add_argument("id")
    s.add_argument("--reason", required=True)
    sub.add_parser("render")
    a = ap.parse_args()

    today = date.fromisoformat(a.today) if a.today else date.today()
    for value in (getattr(a, "date", None), getattr(a, "since", None)):
        if value and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
            print(json.dumps({"error": f"dates are YYYY-MM-DD, got '{value}'"}), file=sys.stderr)
            return 1
    directory = Path(a.dir)
    gaps_path, ev_path = directory / "gaps.csv", directory / "gap-evidence.csv"
    gaps, evidence = read_csv(gaps_path, GAP_COLS), read_csv(ev_path, EV_COLS)
    result = {}
    try:
        if a.cmd == "list":
            sel = gaps if a.status == "all" else [g for g in gaps if g["status"] == a.status]
            rows = [describe(g, evidence, gaps) for g in sel]
            if a.posting:
                ref = posting_ref(a.posting)
                logged = {resolve_quiet(gaps, e["gap_id"]) for e in evidence if e["posting"] == ref}
                rows = [r for r in rows if r["id"] in logged]
            if a.since:
                rows = [r for r in rows if r["last_seen"] >= a.since]
            rows.sort(key=lambda r: (-r["postings"], -r["required_in"], r["id"]))
            print(json.dumps({"gaps": rows, "total_postings": len({e["posting"] for e in evidence})}, indent=1, ensure_ascii=False))
            return 0
        if a.cmd == "add":
            dupe = next((g for g in gaps if g["gap"].strip().casefold() == a.gap.strip().casefold()), None)
            if dupe:
                print(json.dumps({"action": "exists", "gap": describe(dupe, evidence, gaps)}, indent=1, ensure_ascii=False))
                return 0
            g = {c: "" for c in GAP_COLS}
            g.update(id=next_id(gaps), gap=a.gap.strip(), category=a.category.strip(), bridge=(a.bridge or "").strip(),
                     project=a.project or "unsure", status="open", opened=today.isoformat())
            gaps.append(g)
            result = {"action": "added", "gap": g["id"]}
        elif a.cmd == "log":
            ref, added, skipped = posting_ref(a.posting), [], []
            for gid in [x for x in a.gap.split(",") if x.strip()]:
                g = resolve(gaps, gid)
                if any(e["posting"] == ref and resolve_quiet(gaps, e["gap_id"]) == g["id"] for e in evidence):
                    skipped.append(g["id"])
                    continue
                evidence.append({"date": a.date or today.isoformat(), "source": a.source.strip(), "posting": ref, "gap_id": g["id"],
                                 "required": a.required or "", "quote": (a.quote or "").strip()})
                added.append(g["id"])
            result = {"action": "logged", "posting": ref, "added": added, "already_logged": skipped}
        elif a.cmd == "set":
            g = find(gaps, a.id)
            for field in ("gap", "category", "bridge", "project"):
                if getattr(a, field) is not None:
                    g[field] = getattr(a, field).strip()
            result = {"action": "updated", "gap": g["id"]}
        elif a.cmd == "close":
            g, fact = find(gaps, a.id), a.fact.strip().upper()
            if g["status"] != "open":
                raise GapError(f"{g['id']} is {g['status']}, not open")
            status = ledger_status(Path(a.ledger), fact)
            if status is None:
                raise GapError(f"{fact} is not in {a.ledger}: record the work there first (status confirmed, the candidate's words)")
            if status != "confirmed":
                raise GapError(f"{fact} is '{status}' in the ledger; a gap closes only on a confirmed fact")
            g.update(status="closed", closed_on=today.isoformat(), fact_id=fact, evidence=a.evidence.strip())
            result = {"action": "closed", "gap": g["id"], "fact": fact}
        elif a.cmd == "merge":
            g, target = find(gaps, a.id), resolve(gaps, a.into)
            if g["id"] == target["id"]:
                raise GapError("a gap can't be merged into itself")
            if g["status"] != "open" or target["status"] != "open":
                raise GapError("only open gaps merge")
            g.update(status="merged", merged_into=target["id"])
            result = {"action": "merged", "gap": g["id"], "into": target["id"]}
        elif a.cmd == "drop":
            g = find(gaps, a.id)
            if g["status"] != "open":
                raise GapError(f"{g['id']} is {g['status']}, not open")
            g.update(status="dropped", notes=a.reason.strip())
            result = {"action": "dropped", "gap": g["id"]}
    except GapError as e:
        print(json.dumps({"error": str(e)}), file=sys.stderr)
        return 1
    if a.cmd != "render":
        write_csv(gaps_path, GAP_COLS, gaps)
        write_csv(ev_path, EV_COLS, evidence)
    result["view"] = str(render(directory, gaps, evidence, today))
    print(json.dumps(result, indent=1, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
