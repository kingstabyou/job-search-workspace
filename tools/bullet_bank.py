#!/usr/bin/env python3
"""Bullet bank: every resume bullet's alternative wordings, scored for impact and gated for ATS safety.

Each point is one achievement from 01-career-facts; each variant is a different way to tell it. Only facts in
the knowledge base or a non-open ledger entry may appear: every point names its fact IDs, and the tool refuses
a point that cites an `open` or `superseded` fact, or one the ledger doesn't have. Scoring reuses
resume_check.py's own word lists and regexes, so a variant that passes the gates here will not raise a
per-bullet checker finding.

The data is the candidate's (personal, git-ignored): 02-resume/bullet-bank.json
  {"resumes": {"M": "master", "A": "acme_backend-engineer"},
   "chars_per_line": 115,
   "beneficiaries": ["customers", "traders", "nurses"],
   "points": [{"id": "P1", "title": "Order API", "used_in": ["M", "A"], "keywords": ["Java", "Kafka"],
               "facts": ["F-003", "F-007"],
               "variants": [{"id": "a", "angle": "current", "text": "Built ...", "human": 2, "note": "..."}]}],
   "picks": [{"resume": "master", "picks": "P1b P2a", "checker": "85 -> 91", "notes": "..."}]}
`human` (0-3) is the judged part of the score: 3 reads like a person telling what happened, with one
concrete detail; 1 is accurate but a keyword list. The candidate picks; nothing here edits a resume.

Usage (from the workspace root; python3 on macOS/Linux):
  python tools/bullet_bank.py [--data 02-resume/bullet-bank.json] [--out 02-resume/bullet-bank.md] [--json]
"""
import argparse
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import resume_check as rc  # noqa: E402

ROOT = rc.ROOT
DATA = ROOT / "02-resume" / "bullet-bank.json"
OUT = ROOT / "02-resume" / "bullet-bank.md"
LEDGER = ROOT / "01-career-facts" / "fact-ledger.md"

# Openers that carry ownership or a visible result, on top of the checker's STRONG_HINT list.
VIVID = rc.STRONG_HINT | {"restored", "ended", "retired", "cleared", "turned", "kept", "replaced", "automated",
                          "uncovered", "taught", "freed", "mapped", "took", "moved", "shipped", "brought", "gave",
                          "tested", "closed", "surfaced", "enabled", "validated"}
BENEFICIARIES = ["customers?", "clients?", "users?", "developers?", "engineers?", "team", "teams", "staff", "departments?",
                 "analysts?", "QA", "product managers?", "partners?", "students?", "patients?", "operators?", "org"]
CHARS_PER_LINE = 115  # Modern Deedy body width, measured with pdftotext on built PDFs; set chars_per_line for another template


def ledger_statuses(path: Path) -> dict[str, str]:
    if not path.is_file():
        return {}
    out, current = {}, None
    for line in path.read_text(encoding="utf-8", errors="replace").splitlines():
        m = re.match(r"^###\s+(F-\d+)\b", line)
        if m:
            current = m.group(1)
            out[current] = ""
            continue
        s = re.match(r"^-\s*\*\*Status:\*\*\s*`?([a-z]+)", line)
        if s and current and not out[current]:
            out[current] = s.group(1)
    return out


def score(text: str, kws: list[str], who: re.Pattern, chars_per_line: int):
    w = rc.words(text)
    first = w[0] if w else ""
    low = " " + text.lower() + " "
    clauses = text.count(";") + text.count("(") + text.count(":")
    gates = []
    if first.lower() in rc.WEAK_VERBS:
        gates.append(f"weak opener '{first}'")
    if not rc.is_past(first):
        gates.append(f"'{first}' not past tense")
    for name, lst in (("buzzword", rc.BUZZWORDS), ("filler", rc.FILLER)):
        hit = [x for x in lst if re.search(rf"\b{re.escape(x)}\b", low)]
        if hit:
            gates.append(f"{name}: {', '.join(hit)}")
    pr = sorted({x for x in re.findall(r"\b\w+\b", low) if x in rc.PRONOUNS})
    if pr:
        gates.append("pronoun: " + ", ".join(pr))
    if re.search(r"\b(was|were|been|being|is|are)\s+\w+(ed|en)\b", low):
        gates.append("passive voice")
    if "—" in text:
        gates.append("em dash")
    brit = [m.group(0) for m in rc.BRITISH.finditer(text) if m.group(0).lower() not in rc.BRITISH_OK
            and re.search(r"(isation|ising|ised|yse|ysing|our$|lled|lling)", m.group(0).lower())]
    if brit:
        gates.append("British spelling: " + ", ".join(brit))
    if clauses >= 3:
        gates.append(f"{clauses} colons/semicolons/brackets")
    if len(w) > 32:
        gates.append(f"{len(w)} words")
    lines = -(-len(text) // chars_per_line)
    if lines > 2:
        gates.append(f"~{lines} lines")
    dropped = [k for k in kws if k.lower() not in text.lower()]
    nums = [n for n in rc.metric_numbers(text) if re.search(r"\d", n)]
    pts = {
        "number": 2 if nums else 0,
        "outcome": 2 if rc.OUTCOME.search(text) else 0,
        "who": 1 if who.search(text) else 0,
        "opener": 1 if first.lower() in VIVID else 0,
        "skim": 1 if len(w) <= 26 and clauses <= 1 else 0,
    }
    return pts, gates, dropped, len(w), lines


def check_facts(points: list[dict], statuses: dict[str, str]) -> list[str]:
    errors = []
    for p in points:
        facts = p.get("facts") or []
        if not facts:
            errors.append(f"{p.get('id')}: no facts listed; every point names the ledger IDs it rests on")
        for f in facts:
            st = statuses.get(f)
            if st is None:
                errors.append(f"{p.get('id')}: {f} is not in the fact ledger")
            elif st in ("open", "superseded"):
                errors.append(f"{p.get('id')}: {f} is {st}; it can't back a bullet")
    return errors


def build(doc: dict, statuses: dict[str, str]) -> tuple[list[str], list[dict]]:
    resumes = doc.get("resumes") or {}
    cpl = int(doc.get("chars_per_line") or CHARS_PER_LINE)
    who = re.compile(r"\b(" + "|".join(BENEFICIARIES + list(doc.get("beneficiaries") or [])) + r")\b", re.I)
    out, summary = [], []
    for p in doc.get("points") or []:
        pid, kws, variants = p["id"], p.get("keywords") or [], p.get("variants") or []
        used = ", ".join(resumes.get(c, c) for c in p.get("used_in") or []) or "none yet"
        out += [f"\n### {pid} · {p.get('title', '')}\n",
                f"Used in: {used} · ATS terms it carries: {', '.join(kws) or '-'} · Facts: {', '.join(p.get('facts') or [])}\n",
                "| ID | Angle | Wording | Impact | ATS | Note |", "| --- | --- | --- | --- | --- | --- |"]
        best, rows = None, []
        for v in variants:
            pts, gates, dropped, nw, lines = score(v["text"], kws, who, cpl)
            human = int(v.get("human") or 0)
            total = sum(pts.values()) + human
            parts = (f"**{total}**/10 <br>num {pts['number']} · result {pts['outcome']} · who {pts['who']} · "
                     f"opener {pts['opener']} · skim {pts['skim']} · human {human}")
            ats = ("pass" if not gates else "**fail**: " + "; ".join(gates)) + f" <br>{nw} words, ~{lines} lines"
            if dropped:
                ats += f" <br>drops: {', '.join(dropped)}"
            cell = lambda x: str(x or "").replace("|", "\\|")
            out.append(f"| {pid}{v['id']} | {cell(v.get('angle'))} | {cell(v['text'])} | {parts} | {ats} | {cell(v.get('note'))} |")
            rows.append({"id": f"{pid}{v['id']}", "score": total, "gates": gates, "dropped": dropped})
            if not gates and (best is None or (total, human) > (best[1], best[2])):
                best = (v["id"], total, human)
        current = rows[0]["score"] if rows else None
        summary.append({"point": pid, "title": p.get("title", ""), "current": current,
                        "best": f"{pid}{best[0]}" if best else None, "best_score": best[1] if best else None, "variants": rows})
    head = [
        "# Bullet bank: wordings and impact scores",
        "",
        "Every resume bullet, with its current wording and other ways to tell the same fact. Generated by "
        "`python tools/bullet_bank.py` from `02-resume/bullet-bank.json`; edit that file, not this one.",
        "",
        "**Rules.** Every variant uses only facts in `01-career-facts`; each point lists the ledger IDs it rests on, and the "
        "tool refuses open or superseded ones. Swapping wordings never adds a claim.",
        "",
        "**Impact score (10).** Seven points come from `resume_check.py`'s own rules: number (2) if the bullet has a metric; "
        "result (2) only if it uses one of the checker's outcome words, because a result told any other way fails its "
        "accomplishment check; who (1) if it names who benefited; opener (1) for a verb that shows ownership or a result; "
        "skim (1) at 26 words or fewer with at most one colon or bracket. Three points are judged: human touch.",
        "",
        "**ATS gates (pass/fail).** The checker's per-bullet checks: past-tense, non-weak opener; no buzzwords, filler, "
        "pronouns, passive voice, em dashes or British spellings; fewer than three colons, semicolons or brackets; 32 "
        "words or fewer; about two lines or fewer. 'Drops' lists ATS terms the point carries that the variant doesn't: "
        "pick it only where the page has the term elsewhere.",
        "",
        "## Recommended picks per resume",
        "",
        "| Resume | Picks (page order) | Checker before → after | Notes |",
        "| --- | --- | --- | --- |",
    ]
    head += [f"| {k.get('resume', '')} | {k.get('picks', '')} | {k.get('checker', '')} | {k.get('notes', '')} |"
             for k in doc.get("picks") or []] or ["| | none yet | | |"]
    head += ["", "## Best passing variant per point", "", "| Point | Current | Best variant | Score |", "| --- | --- | --- | --- |"]
    head += [f"| {s['point']} · {s['title']} | {s['current']} | {s['best'] or '-'} | {s['best_score'] or '-'} |" for s in summary]
    return head + out, summary


def main() -> int:
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")
        except AttributeError:
            pass
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--data", default=str(DATA))
    ap.add_argument("--out", default=str(OUT))
    ap.add_argument("--ledger", default=str(LEDGER))
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    data = Path(a.data)
    if not data.is_file():
        print(json.dumps({"error": f"{data} not found: /apply's bullet-bank step writes it from the knowledge base"}), file=sys.stderr)
        return 1
    doc = json.loads(data.read_text(encoding="utf-8"))
    errors = check_facts(doc.get("points") or [], ledger_statuses(Path(a.ledger)))
    if errors:
        print(json.dumps({"error": "unsupported facts", "details": errors}, indent=1), file=sys.stderr)
        return 2
    lines, summary = build(doc, ledger_statuses(Path(a.ledger)))
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    Path(a.out).write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(json.dumps({"wrote": a.out, "points": summary} if a.json else {"wrote": a.out, "points": len(summary)}, indent=1, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
