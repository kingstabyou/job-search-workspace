#!/usr/bin/env python3
"""Screening simulation: how recruiter searches and Workday-style AI grading see a resume.

Both mechanisms are published, so they can be simulated against the harvested
postings in 08-search/harvest/details/ (from /harvest):

  search        Recruiter keyword / Boolean search (ATS candidate databases,
                LinkedIn Recruiter). A search finds a resume only when its text
                carries the exact term the recruiter typed. Builds the searches
                each posting implies (title family AND its required skills, in
                the posting's own spelling) and runs them on the PDF's text
                layer, plus the years-of-experience filter a parser can compute.

  grade-prep    Workday HiredScore grading (doc.workday.com, Aug 2026 release):
  grade-record  an LLM checks each screenable qualification against the parsed
  grade-report  resume; all basic qualifications met gives A/B, and the share of
                preferred ones met splits A from B (C/D likewise). prep writes
                batches of qualifications, a Haiku `resume-grader` agent judges
                each one with a verbatim line of the resume as evidence, record
                validates and stores it, report gives the grades and what costs
                them.

Every result is filed under a version label taken from the PDF's text, so two
versions of the resume can be compared and nothing is graded twice.

Title families (which postings count, and the job titles a recruiter would
search for them) default to the software families below; a candidate in another
field writes 03-applications/screening/families.json:
  {"families": {"<name>": {"title_regex": "...", "search_titles": ["...", "..."]}},
   "not_target": "<regex of titles to leave out>"}

Usage (from the workspace root; python3 on macOS/Linux):
  python tools/screen_sim.py search [--pdf P] [--compare P2] [--family F,F] [--out FILE]
  python tools/screen_sim.py grade-prep [--pdf P] [--family F,F] [--limit N] [--batch-size 20]
  python tools/screen_sim.py grade-record <label> <batch> <key> --file F
  python tools/screen_sim.py grade-report <label> [--compare <label2>] [--out FILE]

One application instead of the harvest: write its posting in the harvest's details
format (what `harvest.py extract` takes; validated here) to a folder such as
03-applications/<app>/screening/details/<key>.json and pass `--details <folder>` to
search and grade-prep. Every posting in that folder counts, whatever its title,
employment type or work-authorization line, since the candidate chose to apply.

It never rewrites the resume. A missing term the career facts can't support is a
gap for the gap tracker (framework/gaps.md), not an edit.
"""

import argparse
import glob
import json
import os
import re
import sys
import unicodedata
from collections import Counter
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from resume_check import (ALIASES, MASTER, PDF_NAME, ROOT, canonical_terms, find_term,  # noqa: E402
                          market_terms, pdf_text, version_label, vocabulary)
from harvest import validate_details  # noqa: E402

HARVEST = Path(os.environ.get("JD_HARVEST_DIR") or ROOT / "08-search" / "harvest") / "details"
GRADES = ROOT / "03-applications" / "screening"
SETTINGS = {"skip_excluded": True, "chosen": False}

# Title families: the OR-clause a recruiter puts in front of the skills. A
# posting belongs to the first family whose pattern matches its title.
FAMILIES = {
    "ai": (re.compile(r"\bai\b|\bml\b|machine learning|\bllm|gen ?ai|generative|agent|applied ai", re.I),
           ["AI Engineer", "AI Developer", "Machine Learning Engineer", "ML Engineer", "LLM", "Generative AI",
            "Software Engineer", "Software Developer"]),
    "backend": (re.compile(r"java|back.?end|software|full.?stack|api|developer|programmer|platform engineer", re.I),
                ["Software Engineer", "Software Developer", "Backend Engineer", "Backend Developer", "Back-end",
                 "Java Developer", "Java Engineer", "Programmer"]),
}
NOT_TARGET = re.compile(r"electrical|mechanical|civil|manager|director|scientist|analyst|sales|support|administrator"
                        r"|in test|\bqa\b|quality assurance|recruit|designer|intern\b|co-?op|student|data engineer"
                        r"|technician|architect|consultant|security engineer|site reliability|\bsre\b|devops", re.I)


def load_families() -> None:
    """Replace the built-in software families with the candidate's own, if they wrote any."""
    global NOT_TARGET
    path = GRADES / "families.json"
    if not path.is_file():
        return
    doc = json.loads(path.read_text(encoding="utf-8"))
    if doc.get("families"):
        FAMILIES.clear()
        for name, f in doc["families"].items():
            FAMILIES[name] = (re.compile(f["title_regex"], re.I), list(f.get("search_titles") or []))
    if doc.get("not_target"):
        NOT_TARGET = re.compile(doc["not_target"], re.I)


SENIORITY_WORDS = re.compile(r"\b(senior|sr\.?|junior|jr\.?|lead|staff|principal|intermediate|ii|iii|iv|i|1|2|3)\b", re.I)
MONTH = r"(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?"
RANGE = re.compile(rf"(?:{MONTH}\s+)?((?:19|20)\d\d)\s*[–—-]\s*(?:(?:{MONTH}\s+)?((?:19|20)\d\d)|(Present|Current|Now))", re.I)


# ---------------------------------------------------------------- postings

def load_postings(families: list[str]) -> list[dict]:
    out = []
    for f in sorted(glob.glob(str(HARVEST / "*.json"))):
        try:
            d = json.loads(Path(f).read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            continue
        if not d.get("is_posting") or not d.get("matches_listing"):
            continue
        title = d.get("title") or ""
        fam = next((k for k, (rx, _) in FAMILIES.items() if rx.search(title)), None)
        if SETTINGS["chosen"]:
            # --details: postings the candidate chose; check the format, skip the filters
            errs = validate_details(d)
            if errs:
                print(f"skipped {Path(f).name}: {'; '.join(errs)}", file=sys.stderr)
                continue
            d["family"] = fam or next(iter(FAMILIES))
            d.setdefault("key", Path(f).stem)
            out.append(d)
            continue
        if fam not in families or NOT_TARGET.search(title):
            continue
        if SETTINGS["skip_excluded"] and (d.get("work_auth") or {}).get("label") == "excludes-permit-holders":
            continue
        if (d.get("employment") or {}).get("value") not in ("permanent", "unclear"):
            continue
        if (d.get("seniority") or {}).get("level") in ("manager", "principal"):
            continue
        d["family"] = fam
        d.setdefault("key", Path(f).stem)
        out.append(d)
    return out


def core_title(title: str) -> str:
    t = re.split(r"\s[-–|,(]\s?|\(", title)[0]
    t = SENIORITY_WORDS.sub(" ", t)
    return " ".join(t.split())


def norm(s: str) -> str:
    s = unicodedata.normalize("NFKC", s)
    s = s.replace("’", "'").replace("‘", "'").replace("“", '"').replace("”", '"').replace("∼", "~")
    s = re.sub(r"[–—]", "-", s)
    s = re.sub(r"-\s*\n\s*", "-", s)   # a hyphenated word broken across lines
    return re.sub(r"\s+", " ", s).strip().lower()


# ---------------------------------------------------------------- search

def parser_years(text: str, today: date) -> tuple[float | None, list[str]]:
    """Years of experience a parser can compute: only ranges with four-digit years count,
    and only inside the experience section (education dates are not experience)."""
    m = re.search(r"(?is)experience\b(.*?)(?=^\s*(?:education|skills|projects|certifications)\b|\Z)", text, re.M)
    text = m.group(1) if m else text
    spans, seen = [], []
    for m in RANGE.finditer(text):
        a = int(m.group(1))
        b = today.year if m.group(3) else int(m.group(2))
        if b >= a:
            spans.append((a, b))
            seen.append(m.group(0))
    if not spans:
        return None, []
    spans.sort()
    total, cur = 0, list(spans[0])
    for a, b in spans[1:]:
        if a <= cur[1]:
            cur[1] = max(cur[1], b)
        else:
            total += cur[1] - cur[0]
            cur = [a, b]
    total += cur[1] - cur[0]
    return float(total), seen


def posting_terms(d: dict, terms: dict) -> tuple[list[tuple[str, str]], list[tuple[str, str]]]:
    """(canonical, posting spelling) for required and preferred skills, in the posting's order."""
    req_text = " \n ".join(d.get("must_have") or [])
    nice_text = " \n ".join(d.get("nice_to_have") or [])
    req, nice = [], []
    for canon, spell in terms.items():
        r = find_term(req_text, spell)
        if r:
            pos = req_text.find(r)
            req.append((pos, canon, r))
            continue
        n = find_term(nice_text, spell)
        if n:
            nice.append((nice_text.find(n), canon, n))
    return [(c, s) for _, c, s in sorted(req)], [(c, s) for _, c, s in sorted(nice)]


def search_one(d: dict, text: str, terms: dict, years: float | None) -> dict:
    req, nice = posting_terms(d, terms)
    rows = []
    for canon, form in req:
        exact = find_term(text, [form])
        other = None if exact else find_term(text, terms[canon])
        if other and other.lower() == form.lower():   # same word, different case: a search still finds it
            exact, other = other, None
        rows.append({"term": canon, "posting_form": form, "exact": bool(exact), "resume_form": exact or other})
    fam_hit = any(find_term(text, [t]) for t in FAMILIES[d["family"]][1])
    ct = core_title(d.get("title") or "")
    title_hit = bool(ct) and norm(ct) in norm(text)
    hit = [r["exact"] for r in rows]
    ymin = (d.get("seniority") or {}).get("years_min")
    return {
        "key": d["key"], "title": d.get("title"), "company": d.get("hiring_company") or d.get("company"),
        "family": d["family"], "url": d.get("source_url") or d.get("listing_url"),
        "core_title": ct, "exact_title": title_hit, "family_title": fam_hit,
        "required": rows, "preferred": [c for c, _ in nice],
        "top3_found": fam_hit and all(hit[:3]), "all_found": fam_hit and all(hit),
        "years_min": ymin, "years_filter": None if not ymin else (None if years is None else years >= ymin),
    }


def search_summary(res: list[dict]) -> dict:
    n = len(res) or 1
    blocking, other = Counter(), Counter()
    for r in res:
        for t in r["required"]:
            if not t["exact"]:
                blocking[t["term"]] += 1
                if t["resume_form"]:
                    other[t["term"]] += 1
    with_years = [r for r in res if r["years_min"]]
    return {
        "postings": len(res),
        "exact_title": sum(r["exact_title"] for r in res) / n,
        "top3_found": sum(r["top3_found"] for r in res) / n,
        "all_found": sum(r["all_found"] for r in res) / n,
        "years_postings": len(with_years),
        "years_unknown": sum(r["years_filter"] is None for r in with_years),
        "years_fail": sum(r["years_filter"] is False for r in with_years),
        "blocking": blocking, "other_spelling": other,
        "required_counts": Counter(t["term"] for r in res for t in r["required"]),
    }


def cmd_search(a) -> int:
    fams = a.family.split(",")
    posts = load_postings(fams)
    vocab = list(market_terms(2)[0]) + list(ALIASES) + vocabulary()
    terms = canonical_terms(vocab)
    runs = []
    for pdf in [Path(a.pdf)] + ([Path(a.compare)] if a.compare else []):
        text = pdf.read_text(encoding="utf-8") if pdf.suffix == ".txt" else pdf_text(pdf)
        keep = label_dir(version_label(text)) / "resume.txt"   # so this version can be compared after a rebuild
        if not keep.exists():
            keep.parent.mkdir(parents=True, exist_ok=True)
            keep.write_text(text, encoding="utf-8")
        yrs, ranges = parser_years(text, date.today())
        res = [search_one(d, text, terms, yrs) for d in posts]
        runs.append({"pdf": pdf, "label": version_label(text), "years": yrs, "ranges": ranges,
                     "results": res, "sum": search_summary(res)})
    if a.json:
        print(json.dumps([{**r, "pdf": str(r["pdf"]), "sum": {k: v for k, v in r["sum"].items()}} for r in runs],
                         indent=1, ensure_ascii=False, default=dict))
        return 0
    out = render_search(runs, fams)
    if a.out:
        Path(a.out).write_text(out, encoding="utf-8")
        s = runs[0]["sum"]
        print(f"wrote {a.out}  ({s['postings']} postings; found by 3-skill search {round(100 * s['top3_found'])}%)")
    else:
        print(out)
    return 0


def pct(x: float) -> str:
    return f"{round(100 * x)}%"


def render_search(runs: list[dict], fams: list[str]) -> str:
    base = runs[0]
    s = base["sum"]
    cols = [f"`{r['label']}`" for r in runs]
    scope = (f"{s['postings']} chosen posting(s) from `{HARVEST.name}/` (no filters)" if SETTINGS["chosen"] else
             f"{s['postings']} harvested postings (families above; no permit-excluding, contract or manager postings)")
    L = [f"# Recruiter search simulation ({'chosen' if SETTINGS['chosen'] else ', '.join(fams)} postings)", "",
         f"Run {date.today().isoformat()} by `tools/screen_sim.py search` on {scope}. Each posting implies a recruiter "
         "search: the title family OR its synonyms, AND its required skills spelled as the posting spells them. "
         "Keyword search matches exact terms only, so a skill written another way is not found.", "",
         "| Measure | " + " | ".join(cols) + " |", "| --- |" + " --- |" * len(runs),
         "| Found by title + first 3 required skills | " + " | ".join(pct(r["sum"]["top3_found"]) for r in runs) + " |",
         "| Found by title + every required skill | " + " | ".join(pct(r["sum"]["all_found"]) for r in runs) + " |",
         "| Exact posting title appears in the resume | " + " | ".join(pct(r["sum"]["exact_title"]) for r in runs) + " |",
         "| Years a parser can compute (four-digit-year ranges) | " +
         " | ".join("none found" if r["years"] is None else f"{r['years']:.0f}" for r in runs) + " |",
         f"| Postings with a years minimum where that filter drops you or can't tell | " +
         " | ".join(f"{r['sum']['years_fail'] + r['sum']['years_unknown']} of {r['sum']['years_postings']}" for r in runs) + " |",
         ""]
    if base["years"] is None:
        L += ["**Years filter:** no date range on the page has a four-digit year (e.g. \"Jan'23\"), so a parser that "
              "computes years of experience finds none, and a recruiter's \"5+ years\" filter has nothing to count. "
              "Fix: \"Jan 2023 – Oct 2026\" (ledger RW-3).", ""]
    L += ["## Skills that most often stop a search finding the resume", "",
          "Count of postings that require the skill and whose spelling of it is not in the resume. *Other spelling* "
          "means the resume has the skill under another name (fix with the posting's form where true). The rest are "
          "either absent wording for real work (check the career facts) or real gaps (gap tracker).", "",
          "| Skill | Required in | " + " | ".join(f"Not found ({c})" for c in cols) + " | Resume has it as |",
          "| --- | --- |" + " --- |" * len(runs) + " --- |"]
    forms = {}
    for r in base["results"]:
        for t in r["required"]:
            if not t["exact"] and t["resume_form"]:
                forms.setdefault(t["term"], Counter())[f"{t['resume_form']} (posting: {t['posting_form']})"] += 1
    for term, n in s["blocking"].most_common(30):
        have = forms.get(term)
        shown = have.most_common(1)[0][0] if have else "—"
        L.append(f"| {term} | {s['required_counts'][term]} | " +
                 " | ".join(str(r["sum"]["blocking"].get(term, 0)) for r in runs) + f" | {shown} |")
    L += ["", "## Required skills the resume already matches", "",
          ", ".join(f"{t} ({n})" for t, n in s["required_counts"].most_common(40) if t not in s["blocking"]) or "—", ""]
    near = [r for r in base["results"] if r["family_title"] and sum(not t["exact"] for t in r["required"]) == 1]
    L += [f"## One skill away ({len(near)} postings)", "",
          "Postings where every required skill but one is found. The missing one is the single change that would "
          "put the resume into that search, if the work is real.", "", "| Posting | Company | Missing |", "| --- | --- | --- |"]
    for r in sorted(near, key=lambda r: r["title"] or "")[:40]:
        miss = next(t for t in r["required"] if not t["exact"])
        L.append(f"| [{r['title']}]({r['url']}) | {r['company']} | {miss['posting_form']}"
                 f"{' (resume: ' + miss['resume_form'] + ')' if miss['resume_form'] else ''} |")
    if len(near) > 40:
        L.append(f"| … {len(near) - 40} more in `--json` | | |")
    L += ["", "Limits: real searches are typed by people, so these are the searches a posting implies, not the ones "
          "run. LinkedIn Recruiter also ranks by profile signals this can't see. Method: `framework/resume-checker.md`.", ""]
    return "\n".join(L)


# ---------------------------------------------------------------- grading

def label_dir(label: str) -> Path:
    return GRADES / label


def cmd_grade_prep(a) -> int:
    pdf = Path(a.pdf)
    text = pdf_text(pdf)
    label = version_label(text)
    d = label_dir(label)
    (d / "batches").mkdir(parents=True, exist_ok=True)
    (d / "grades").mkdir(exist_ok=True)
    (d / "work").mkdir(exist_ok=True)
    (d / "resume.txt").write_text(text, encoding="utf-8")
    meta = d / "meta.json"
    if not meta.exists():
        meta.write_text(json.dumps({"label": label, "pdf": str(pdf.relative_to(ROOT) if pdf.is_relative_to(ROOT) else pdf),
                                    "created": date.today().isoformat()}, indent=1), encoding="utf-8")
    done = {p.stem for p in (d / "grades").glob("*.json")}
    queued = set()
    for b in (d / "batches").glob("*.json"):
        queued |= {e["key"] for e in json.loads(b.read_text(encoding="utf-8"))["entries"]}
    posts = [p for p in load_postings(a.family.split(",")) if p["key"] not in done and p["key"] not in queued]
    if a.keys:
        want = set(a.keys.split(","))
        posts = [p for p in posts if p["key"] in want]
    posts = [p for p in posts if (p.get("must_have") or p.get("nice_to_have"))][: a.limit or None]
    n0 = len(list((d / "batches").glob("*.json")))
    made = []
    for i in range(0, len(posts), a.batch_size):
        name = f"grade-{n0 + len(made) + 1:03d}"
        entries = []
        for p in posts[i:i + a.batch_size]:
            quals = [{"id": f"b{j + 1}", "kind": "basic", "q": q} for j, q in enumerate(p.get("must_have") or [])]
            quals += [{"id": f"p{j + 1}", "kind": "preferred", "q": q} for j, q in enumerate(p.get("nice_to_have") or [])]
            entries.append({"key": p["key"], "title": p.get("title"), "company": p.get("hiring_company") or p.get("company"),
                            "url": p.get("source_url") or p.get("listing_url"), "quals": quals})
        (d / "batches" / f"{name}.json").write_text(json.dumps(
            {"batch": name, "label": label, "resume_text": (d / "resume.txt").relative_to(ROOT).as_posix(),
             "work_dir": (d / "work" / name).relative_to(ROOT).as_posix(), "entries": entries}, indent=1, ensure_ascii=False),
            encoding="utf-8")
        (d / "work" / name).mkdir(exist_ok=True)
        made.append(name)
    print(json.dumps({"label": label, "dir": d.relative_to(ROOT).as_posix(), "already_graded": len(done),
                      "already_queued": len(queued), "new_postings": len(posts), "batches": made}, indent=1))
    return 0


def cmd_grade_record(a) -> int:
    d = label_dir(a.label)
    batch = json.loads((d / "batches" / f"{a.batch}.json").read_text(encoding="utf-8"))
    entry = next((e for e in batch["entries"] if e["key"] == a.key), None)
    if not entry:
        print(json.dumps({"ok": False, "errors": [f"{a.key} is not in batch {a.batch}"]}))
        return 1
    try:
        got = json.loads(Path(a.file).read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as e:
        print(json.dumps({"ok": False, "errors": [f"cannot read {a.file}: {e}"]}))
        return 1
    resume = norm((d / "resume.txt").read_text(encoding="utf-8"))
    errors, by_id = [], {q["id"]: q for q in got.get("quals", []) if isinstance(q, dict)}
    for q in entry["quals"]:
        g = by_id.get(q["id"])
        if not g:
            errors.append(f"{q['id']}: missing")
            continue
        if g.get("verdict") not in ("met", "partial", "unmet"):
            errors.append(f"{q['id']}: verdict must be met, partial or unmet")
        ev = g.get("evidence")
        if g.get("verdict") in ("met", "partial"):
            if not ev:
                errors.append(f"{q['id']}: {g.get('verdict')} needs evidence (a verbatim piece of the resume)")
            elif norm(ev).strip(" .…\"'") not in resume:
                errors.append(f"{q['id']}: evidence is not verbatim resume text: {ev[:80]!r}")
        if g.get("verdict") != "met" and g.get("missing") not in ("wording", "absent", None):
            errors.append(f"{q['id']}: missing must be wording or absent")
    extra = set(by_id) - {q["id"] for q in entry["quals"]}
    if extra:
        errors.append(f"unknown ids: {sorted(extra)}")
    if errors:
        print(json.dumps({"ok": False, "errors": errors}, ensure_ascii=False))
        return 1
    rec = {"key": a.key, "title": entry["title"], "company": entry["company"], "url": entry["url"],
           "batch": a.batch, "graded": date.today().isoformat(), "injection": got.get("injection"),
           "quals": [{**q, **{k: by_id[q["id"]].get(k) for k in ("verdict", "evidence", "missing", "note")}}
                     for q in entry["quals"]]}
    rec.update(grade_of(rec["quals"]))
    (d / "grades" / f"{a.key}.json").write_text(json.dumps(rec, indent=1, ensure_ascii=False), encoding="utf-8")
    print(json.dumps({"ok": True, "grade": rec["grade"]}))
    return 0


def grade_of(quals: list[dict]) -> dict:
    """HiredScore's published rule. Partial counts half toward a share, never toward 'all met'."""
    def share(qs):
        return sum(1.0 if q["verdict"] == "met" else 0.5 if q["verdict"] == "partial" else 0.0 for q in qs) / len(qs) if qs else None
    basic = [q for q in quals if q["kind"] == "basic"]
    pref = [q for q in quals if q["kind"] == "preferred"]
    all_basic = all(q["verdict"] == "met" for q in basic)
    bs, ps = share(basic), share(pref)
    if all_basic:
        g = "A" if ps is None or ps > 0.5 else "B"
    else:
        g = "C" if (bs or 0) > 0.5 else "D"
    return {"grade": g, "basic_share": bs, "preferred_share": ps,
            "basic_unmet": [q["id"] for q in basic if q["verdict"] != "met"]}


def load_grades(label: str) -> list[dict]:
    return [json.loads(p.read_text(encoding="utf-8")) for p in sorted((label_dir(label) / "grades").glob("*.json"))]


def cmd_grade_report(a) -> int:
    runs = [(a.label, load_grades(a.label))] + ([(a.compare, load_grades(a.compare))] if a.compare else [])
    if not runs[0][1]:
        sys.exit(f"no grades under {label_dir(a.label)}; run grade-prep and the resume-grader batches first")
    vocab = canonical_terms(list(market_terms(2)[0]) + list(ALIASES) + vocabulary())
    label, gs = runs[0]
    L = ["# AI screening simulation (Workday HiredScore rules)", "",
         f"Graded {date.today().isoformat()}: {len(gs)} postings, resume version `{label}`. Each posting's required "
         "(basic) and preferred qualifications were judged met, partly met or unmet against the resume's text layer, "
         "each met one backed by a verbatim resume line. Grade rule from Workday's documentation: every basic "
         "qualification met gives A or B, and more than half the preferred ones met makes it A; otherwise more than "
         "half the basic ones gives C, else D. Partly met counts half toward a share but never as met.", "",
         "| Grade | " + " | ".join(f"`{l}`" for l, _ in runs) + " |", "| --- |" + " --- |" * len(runs)]
    for g in "ABCD":
        L.append(f"| {g} | " + " | ".join(f"{sum(x['grade'] == g for x in xs)} ({pct(sum(x['grade'] == g for x in xs) / len(xs))})"
                                         if xs else "—" for _, xs in runs) + " |")
    unmet = [(x, q) for x in gs for q in x["quals"] if q["kind"] == "basic" and q["verdict"] != "met"]
    wording = [(x, q) for x, q in unmet if q.get("missing") == "wording"]
    resume = (label_dir(label) / "resume.txt").read_text(encoding="utf-8")
    terms = Counter()
    for _, q in unmet:
        for canon, spell in vocab.items():
            if find_term(q["q"], spell) and not find_term(resume, spell):   # only skills the page lacks
                terms[canon] += 1
    L += ["", f"## What costs the grade ({len(unmet)} unmet or partly met basic qualifications)", "",
          f"The grader marks each miss **wording** (the resume shows related work but not this wording) or **absent** "
          f"(nothing on the page). {len(wording)} are wording. Whether the career facts support a fix is decided in "
          "`/resume-review`, from `01-career-facts/`; an absent skill with no real work behind it is a gap.", "",
          "Skills named in missed qualifications that the resume doesn't mention:", "",
          "| Skill | Postings |", "| --- | --- |"]
    L += [f"| {t} | {n} |" for t, n in terms.most_common(25)]
    one = [x for x in gs if x["grade"] in ("C", "D") and len(x["basic_unmet"]) == 1]
    L += ["", f"## One basic qualification from A/B ({len(one)} postings)", "",
          "| Posting | Company | Grade | The one qualification | Grader's note |", "| --- | --- | --- | --- | --- |"]
    for x in sorted(one, key=lambda x: x["title"] or ""):
        q = next(q for q in x["quals"] if q["id"] == x["basic_unmet"][0])
        L.append(f"| [{x['title']}]({x['url']}) | {x['company']} | {x['grade']} | {q['q']} ({q.get('missing') or q['verdict']}) "
                 f"| {q.get('note') or ''} |")
    L += ["", "## Every graded posting", "", "| Grade | Basic unmet | Basic | Preferred | Posting | Company |",
          "| --- | --- | --- | --- | --- | --- |"]
    for x in sorted(gs, key=lambda x: (x["grade"], -(x["basic_share"] or 0))):
        L.append(f"| {x['grade']} | {len(x['basic_unmet'])} | {pct(x['basic_share']) if x['basic_share'] is not None else '—'} | "
                 f"{pct(x['preferred_share']) if x['preferred_share'] is not None else '—'} | [{x['title']}]({x['url']}) | {x['company']} |")
    inj = [x["key"] for x in gs if x.get("injection")]
    if inj:
        L += ["", f"Postings with embedded instructions (ignored by the grader): {', '.join(inj)}"]
    L += ["", "Limits: this applies Workday's published rule with a different model; real grades depend on each "
          "employer's configured qualifications and on Workday's own parse of the file. Method: "
          "`framework/resume-checker.md`.", ""]
    out = "\n".join(L)
    if a.out:
        Path(a.out).write_text(out, encoding="utf-8")
        print(f"wrote {a.out}  ({len(gs)} postings: " + ", ".join(f"{g} {sum(x['grade'] == g for x in gs)}" for g in "ABCD") + ")")
    else:
        print(out)
    return 0


def main() -> int:
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")
        except AttributeError:
            pass
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    sub = ap.add_subparsers(dest="cmd", required=True)
    default_pdf = str(MASTER / PDF_NAME)
    load_families()
    every = ",".join(FAMILIES)
    s = sub.add_parser("search")
    s.add_argument("--pdf", default=default_pdf)
    s.add_argument("--compare", help="another version to run the same searches on: a PDF, or the resume.txt "
                                     "saved under 03-applications/screening/<label>/")
    s.add_argument("--family", default=every)
    s.add_argument("--all-work-auth", action="store_true", help="keep postings that exclude permit holders")
    s.add_argument("--details", help="a folder of posting-details JSON to use instead of the harvest (one application)")
    s.add_argument("--json", action="store_true")
    s.add_argument("--out")
    p = sub.add_parser("grade-prep")
    p.add_argument("--pdf", default=default_pdf)
    p.add_argument("--family", default=every)
    p.add_argument("--all-work-auth", action="store_true", help="keep postings that exclude permit holders")
    p.add_argument("--limit", type=int, default=0)
    p.add_argument("--batch-size", type=int, default=20)
    p.add_argument("--keys", help="comma-separated posting keys to grade instead of the whole selection")
    p.add_argument("--details", help="a folder of posting-details JSON to use instead of the harvest (one application)")
    r = sub.add_parser("grade-record")
    r.add_argument("label")
    r.add_argument("batch")
    r.add_argument("key")
    r.add_argument("--file", required=True)
    g = sub.add_parser("grade-report")
    g.add_argument("label")
    g.add_argument("--compare")
    g.add_argument("--out")
    a = ap.parse_args()
    SETTINGS["skip_excluded"] = not getattr(a, "all_work_auth", False)
    if getattr(a, "details", None):
        global HARVEST
        HARVEST = Path(a.details)
        SETTINGS["chosen"] = True
        if not HARVEST.is_dir():
            sys.exit(f"not a folder: {HARVEST}")
    return {"search": cmd_search, "grade-prep": cmd_grade_prep, "grade-record": cmd_grade_record,
            "grade-report": cmd_grade_report}[a.cmd](a)


if __name__ == "__main__":
    sys.exit(main())
