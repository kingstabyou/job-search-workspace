#!/usr/bin/env python3
"""How often saved postings ask for each technology, and whether the candidate can claim it.

Counts every term of the checker's vocabulary (tools/resume_check.py: TECH_TERMS, ALIASES and
the skill names in 01-career-facts/skills.md) across the postings this workspace has saved:
08-search/postings/ (/scrape), 08-search/harvest/postings/ (/harvest) and 03-applications/*/posting.md
(/apply), one per URL.
Each term is classified against skills.md:

  claimable     a skills.md row marked claimable (yes)
  not-claimable a skills.md row not marked claimable (a known gap, or not defensible yet)
  missing       not in skills.md at all

/upskill uses it to fill 05-upskilling/tech-keywords.md and to weigh gaps.

Usage (from the workspace root; python3 on macOS/Linux):
  python tools/keyword_share.py [--min 2] [--top 60] [--status missing,not-claimable] [--csv FILE] [--json]
  python tools/keyword_share.py --postings DIR [--postings DIR ...]   count other folders instead
"""
import argparse
import csv
import glob
import json
import re
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import resume_check as rc  # noqa: E402  (shared vocabulary and matching)

ROOT = rc.ROOT


def skills_status(path: Path = None) -> dict[str, str]:
    """skills.md skill name (lower case) -> 'claimable' or 'not-claimable', from its table header names."""
    path = path or rc.SKILLS
    if not path.is_file():
        return {}
    out, header = {}, None
    for line in path.read_text(encoding="utf-8", errors="replace").splitlines():
        if not line.lstrip().startswith("|"):
            header = None
            continue
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if all(set(c) <= set("-: ") for c in cells):
            continue
        if header is None:
            header = [c.lower() for c in cells]
            continue
        if "skill" not in header or not cells[header.index("skill")]:
            continue
        name = re.sub(r"[`*]", "", cells[header.index("skill")]).strip()
        col = next((i for i, h in enumerate(header) if h.startswith("claimable")), None)
        yes = col is not None and col < len(cells) and cells[col].strip().lower().startswith("yes")
        out[name.lower()] = "claimable" if yes else "not-claimable"
    return out


def posting_files(dirs: list[str] | None) -> list[str]:
    if dirs:
        return sorted(f for d in dirs for f in glob.glob(str(Path(d) / "**" / "*.*"), recursive=True)
                      if f.endswith((".txt", ".md")))
    return rc.saved_posting_files()


def count(files: list[str]) -> tuple[dict[str, int], dict[str, list[str]]]:
    terms = rc.canonical_terms(rc.vocabulary())
    counts = {}
    for f in files:
        try:
            text = rc.posting_body(Path(f).read_text(encoding="utf-8", errors="replace"))
        except OSError:
            continue
        for canon, spell in terms.items():
            if rc.find_term(text, spell):
                counts[canon] = counts.get(canon, 0) + 1
    return counts, terms


def main() -> int:
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")
        except AttributeError:
            pass
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--min", type=int, default=2, help="drop terms named in fewer postings")
    ap.add_argument("--top", type=int, default=60)
    ap.add_argument("--status", help="only these statuses, e.g. missing,not-claimable")
    ap.add_argument("--postings", action="append", help="count the .txt/.md files in this folder instead")
    ap.add_argument("--skills", help="skills.md to classify against (default 01-career-facts/skills.md)")
    ap.add_argument("--csv", help="also write the full table here (a dated snapshot for 05-upskilling/)")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()

    files = posting_files(a.postings)
    counts, terms = count(files)
    status_of = skills_status(Path(a.skills) if a.skills else None)
    rows = []
    for term, n in sorted(counts.items(), key=lambda kv: (-kv[1], kv[0].lower())):
        if n < a.min:
            continue
        status = next((status_of[s.lower()] for s in [term] + terms.get(term, []) if s.lower() in status_of), "missing")
        rows.append({"term": term, "postings": n, "share": round(n / len(files), 3) if files else 0, "status": status})
    if a.csv:
        Path(a.csv).parent.mkdir(parents=True, exist_ok=True)
        with open(a.csv, "w", encoding="utf-8", newline="") as f:
            w = csv.DictWriter(f, fieldnames=["date", "term", "postings", "share", "status"])
            w.writeheader()
            for r in rows:
                w.writerow({"date": date.today().isoformat(), **r})
    if a.status:
        wanted = {x.strip() for x in a.status.split(",")}
        rows = [r for r in rows if r["status"] in wanted]
    rows = rows[:a.top]
    if a.json:
        print(json.dumps({"postings": len(files), "terms": rows}, indent=1, ensure_ascii=False))
        return 0
    if not files:
        print("No saved postings yet: run /scrape (08-search/postings/) or /apply (03-applications/*/posting.md).")
        return 0
    print(f"{len(files)} postings\n\n| Term | Postings | Share | Status |\n| --- | --- | --- | --- |")
    for r in rows:
        print(f"| {r['term']} | {r['postings']} | {round(100 * r['share'])}% | {r['status']} |")
    return 0


if __name__ == "__main__":
    sys.exit(main())
