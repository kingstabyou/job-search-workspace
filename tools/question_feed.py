#!/usr/bin/env python3
"""Interview question feed: what gets asked, what you can back, what to prepare next.

Sources (documents, posts, reports, your own real interviews) go in as one-line question records in
06-interview-prep/interview-feed/questions.toml, each mapped to topics in topics.toml (the shipped taxonomy is
study/interview-feed/topics.toml; copy it next to questions.toml to add your own links and topics). This tool counts demand per topic,
lines each topic up against your own work (the evidence inventory), the study pages you already have, the postings
that ask for the technology, and your own rating, and says what to prepare next.

    python tools/question_feed.py check                       every id resolves; nothing is unmapped
    python tools/question_feed.py write                       regenerates 06-interview-prep/interview-feed/feed.md
    python tools/question_feed.py next [--track T] [-n 20]   what to prepare next (T: a track from topics.toml)
    python tools/question_feed.py show <topic|domain|text>    one topic: questions, sources, your work, study pages, gap
    python tools/question_feed.py drill [--track T] [--domain D] [--topic ID] [-n 10] [--seed N]
                                                              questions to practise, weighted toward the biggest gaps
    python tools/question_feed.py classify "<question>"       suggested topics for a new question
    python tools/question_feed.py rate <topic> <0-3> [note]   your own rating (0 untouched, 1 can name it, 2 can explain it, 3 can defend it)
    python tools/question_feed.py intake <file>               extract a document to raw/ and list candidate questions with suggested topics
    python tools/question_feed.py inbox                       files in 00-inbox that are not a source yet

Priority = demand x gap. Demand sums, over sources, the source's weight (my-interview 3, interview-report 2, scenario-set
and commentary 1, lists, skills signals and diagrams 0.5) times 1, 1.5 or 2 for a topic mentioned once, twice or three
times or more in that source. Readiness is out of 10: your rating x 2 (0 to 6), plus 2 if you have direct work on it
(1 if adjacent, provisional, personal or a bridge), plus 2 if a study page covers it (8 or more mentions on one page; 1 if any page names it). Gap is
1 - readiness/10. The study score counts pages that mention the topic, not mastery: your rating is the honest part.

Readiness for an interview never makes anything claimable. A skill is claimable only through the fact ledger.
Design and rules: framework/interview-feed.md.
"""

import argparse
import glob
import html
import math
import random
import re
import subprocess
import sys
import tomllib
import unicodedata
import zipfile
import xml.etree.ElementTree as ET
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

ROOT = Path(__file__).resolve().parent.parent
FEED = ROOT / "06-interview-prep" / "interview-feed"
SHIPPED_TOPICS = ROOT / "study" / "interview-feed" / "topics.toml"
TOPICS = FEED / "topics.toml" if (FEED / "topics.toml").exists() else SHIPPED_TOPICS
QUESTIONS = FEED / "questions.toml"
RATINGS = FEED / "ratings.toml"
REPORT = FEED / "feed.md"
RAW = FEED / "raw"
INVENTORY = ROOT / "01-career-facts" / "evidence-inventory.toml"
GAPS = ROOT / "05-upskilling" / "gaps.csv"
GRAPH = ROOT / "06-interview-prep" / "approach-graph.toml"
DOCS = ROOT / "00-inbox"

KINDS = {"topic-list", "interview-report", "scenario-set", "skills-signal", "commentary", "diagram", "my-interview"}
ROUNDS = {"oa": "Online test", "code": "Coding round", "tech": "Technical round", "design": "System design", "lld": "Low-level design",
          "mgr": "Hiring manager", "deep": "Project deep dive", "sig": "Skills signal (not a round)"}
FORMS = {"topic", "concept", "code", "scenario", "design", "behav", "mcq", "signal"}
SKIP_FORMS = {"topic", "signal"}   # not a question you can be asked verbatim
OWN_ORDER = ["direct", "adjacent", "personal", "provisional", "bridge", "practice only", "planned only", "none"]
OWN_POINTS = {"direct": 2, "adjacent": 1, "personal": 1, "provisional": 1, "bridge": 1, "practice only": 0, "planned only": 0, "none": 0}
RATING_WORDS = {0: "untouched", 1: "can name it", 2: "can explain it", 3: "can defend it"}
# Pages that teach, not pages about you. The tracker's plan counts: it names the topics each week covers.
# Lesson decks keep their text in deck.js (the built index.html holds it inside a script, which is stripped below).
STUDY_GLOBS = ["06-interview-prep/**/*.html", "06-interview-prep/**/*.md", "study/**/*.html", "study/**/*.md",
               "study/lessons/*/deck.js"]
STUDY_SKIP = ("story-matrix.md", "approach-graph.md", "README.md", "mock-log.md", "repos", "_engine", "feed.md", "interview-feed")


# ---------------------------------------------------------------- loading

def kw_regex(kw: str) -> re.Pattern:
    k = kw.lower()
    if len(k) <= 3:
        return re.compile(rf"(?<!\w){re.escape(k)}(?!\w)")
    return re.compile(re.escape(k))


class Feed:
    def __init__(self):
        t = tomllib.loads(TOPICS.read_text(encoding="utf-8"))
        self.tracks: dict = t.get("tracks", {"backend": "Backend", "ai": "AI engineering"})
        self.study_pdfs: list = t.get("settings", {}).get("study_pdfs", [])
        self.domains: dict = t["domains"]
        self.actions: dict = t.get("actions", {})
        self.topics: dict = {x["id"]: x for x in t["topic"]}
        self.order = [x["id"] for x in t["topic"]]
        qd = tomllib.loads(QUESTIONS.read_text(encoding="utf-8")) if QUESTIONS.exists() else {}
        self.sources: list = qd.get("source", [])
        self.ignore: list = qd.get("ignore", [])
        self.ratings: dict = {}
        if RATINGS.exists():
            self.ratings = tomllib.loads(RATINGS.read_text(encoding="utf-8")).get("rate", {})
        self.rx = {tid: [kw_regex(k) for k in x["kw"]] for tid, x in self.topics.items()}
        for s in self.sources:
            for q in s["q"]:
                q.setdefault("r", s.get("r", ""))
                q.setdefault("f", s.get("f", "concept"))
        self._demand: dict = {}
        self._study = None
        self._own = None
        self._market = None
        self._ev = None

    # ---- demand
    def demand(self, track: str | None = None) -> dict:
        if track in self._demand:
            return self._demand[track]
        per: dict = defaultdict(lambda: defaultdict(int))
        for s in self.sources:
            if track and s["track"] not in (track, "general"):
                continue
            for q in s["q"]:
                for tp in q["tp"]:
                    per[tp][s["id"]] += 1
        w = {s["id"]: float(s["weight"]) for s in self.sources}
        out = {}
        for tp, by in per.items():
            score = sum(w[sid] * (1 + 0.5 * (min(m, 3) - 1)) for sid, m in by.items())
            out[tp] = {"sources": len(by), "mentions": sum(by.values()), "score": score, "by": dict(by)}
        self._demand[track] = out
        return out

    # ---- your own work
    def inventory(self) -> dict:
        if not INVENTORY.exists():
            return {}
        return {i["id"]: i for i in tomllib.loads(INVENTORY.read_text(encoding="utf-8")).get("item", [])}

    def evidence(self):
        if self._ev is None:
            import evidence_scan as es
            self._ev = es.Evidence()
        return self._ev

    @staticmethod
    def item_label(it: dict) -> str:
        st = it["status"]
        if st == "practice":
            return "practice only"
        if st == "planned":
            return "planned only"
        if st == "confirmed" and it.get("where") not in ("Personal", "Other") and it.get("kind") not in ("project", "education"):
            return "direct"
        if st == "confirmed":
            return "personal"
        return "provisional"

    def own(self) -> dict:
        """topic -> {label, points, items: [(id, label)], bridge: family or None}"""
        if self._own is not None:
            return self._own
        inv, out = self.inventory(), {}
        ev = None
        for tid, t in self.topics.items():
            items = [(i, self.item_label(inv[i])) for i in t.get("core", []) if i in inv]
            for i in t.get("ev", []):   # touches the topic without being the same thing: a confirmed work item counts as adjacent
                if i in inv:
                    lb = self.item_label(inv[i])
                    items.append((i, "adjacent" if lb == "direct" else lb))
            label = min((lb for _, lb in items), key=OWN_ORDER.index, default="none")
            fam = None
            if t.get("terms") and INVENTORY.exists():
                ev = ev or self.evidence()
                tiers = {term: ev.tier(ev.canon(term)) for term in t["terms"]}
                best = min(tiers.values())
                tl = {1: "direct", 2: "provisional", 3: "bridge", 4: "none"}[best]
                if OWN_ORDER.index(tl) < OWN_ORDER.index(label):
                    label = tl
                for term in t["terms"]:
                    if tiers[term] > 1 and ev.canon(term) in ev.family_of:
                        fam = ev.family_of[ev.canon(term)]
                        break
            out[tid] = {"label": label, "points": OWN_POINTS[label], "items": items, "bridge": fam}
        self._own = out
        return out

    # ---- study pages
    def study(self) -> dict:
        """topic -> {files: {name: hits}, level}"""
        if self._study is not None:
            return self._study
        corpus = {}
        for g in STUDY_GLOBS:
            for f in glob.glob(str(ROOT / g), recursive=True):
                p = Path(f)
                if any(s in str(p) for s in STUDY_SKIP):
                    continue
                raw = p.read_text(encoding="utf-8", errors="ignore")
                if p.suffix == ".html":
                    raw = re.sub(r"(?is)<(script|style).*?</\1>", " ", raw)
                    raw = html.unescape(re.sub(r"<[^>]+>", " ", raw))
                corpus[p.relative_to(ROOT).as_posix()] = raw.lower()
        for name in self.study_pdfs:
            p = DOCS / name
            if p.exists():
                txt = pdf_text(p)
                if txt:
                    corpus["00-inbox/" + name] = txt.lower()
        out = {}
        for tid in self.topics:
            files = {}
            for name, text in corpus.items():
                hits = sum(len(rx.findall(text)) for rx in self.rx[tid])
                if hits:
                    files[name] = hits
            n, total = len(files), sum(files.values())
            level = 2 if max(files.values(), default=0) >= 8 else 1 if n else 0   # covered = one page with 8 or more mentions
            out[tid] = {"files": files, "level": level}
        self._study = out
        return out

    # ---- postings
    def market(self) -> dict:
        """topic -> share of harvested in-scope postings whose must-haves or stack name any of its terms"""
        if self._market is not None:
            return self._market
        out = {}
        if not INVENTORY.exists():
            self._market = {"_error": "no evidence inventory yet"}
            return self._market
        try:
            import evidence_scan as es
            import resume_check as rc
            posts = es.harvest_postings(self.evidence())
            texts = []
            for d in posts:
                lines = [l for l in d.get("must_have", []) if isinstance(l, str)] + [l for l in d.get("tech_stack") or [] if isinstance(l, str)]
                texts.append("\n".join(lines))
            for tid, t in self.topics.items():
                if t.get("terms") and posts:
                    rxs = [rc.term_regex(x) for x in t["terms"]]
                    n = sum(any(rx.search(tx) for rx in rxs) for tx in texts)
                    out[tid] = n / len(posts)
            out["_n"] = len(posts)
        except (Exception, SystemExit) as e:   # the harvest is optional context
            out["_error"] = str(e)
        self._market = out
        return out

    # ---- priority
    def rating(self, tid: str) -> int | None:
        r = self.ratings.get(tid)
        return int(r["level"]) if r else None

    def readiness(self, tid: str) -> tuple[int, int, int, int]:
        conf = self.rating(tid) or 0
        own, st = self.own()[tid]["points"], self.study()[tid]["level"]
        return conf * 2 + own + st, conf, own, st

    def ranked(self, track: str | None = None) -> list[dict]:
        dem = self.demand(track)
        rows = []
        for tid, d in dem.items():
            pts, conf, own, st = self.readiness(tid)
            gap = 1 - pts / 10
            rows.append({"id": tid, "topic": self.topics[tid], "demand": d, "gap": gap, "points": pts, "priority": d["score"] * gap})
        rows.sort(key=lambda r: (-r["priority"], -r["demand"]["score"], r["id"]))
        return rows

    def action(self, tid: str) -> str:
        t, own = self.topics[tid], self.own()[tid]
        if own["bridge"] and own["points"] < 2:
            fam = own["bridge"]
            return f"{fam['earn']} (about {fam['hours']} h)"
        base = self.actions.get(t["d"], "Write a one-page explainer, then drill it")
        direct = [i for i, lb in own["items"] if lb == "direct"]
        if direct:
            return f"Prepare the story from {', '.join(direct)} (`evidence_scan.py ask`), then drill it"
        near = [i for i, lb in own["items"] if lb in ("adjacent", "personal", "provisional")]
        if near:
            return f"{base}. Closest real material: {', '.join(near[:3])}"
        return base


def pdf_text(p: Path) -> str:
    try:
        r = subprocess.run(["pdftotext", "-layout", "-enc", "UTF-8", str(p), "-"], capture_output=True, text=True, encoding="utf-8", timeout=60)
        return r.stdout if r.returncode == 0 else ""
    except (OSError, subprocess.SubprocessError):
        return ""


def suggest(feed: Feed, text: str, k: int = 4) -> list[tuple[str, int]]:
    low = text.lower()
    scored = []
    for tid, rxs in feed.rx.items():
        h = sum(1 for rx in rxs if rx.search(low))
        if h:
            scored.append((tid, h))
    scored.sort(key=lambda x: (-x[1], x[0]))
    return scored[:k]


def gap_rows() -> dict:
    if not GAPS.exists():
        return {}
    import csv
    with GAPS.open(encoding="utf-8-sig", newline="") as fh:
        return {row["id"]: row["gap"] for row in csv.DictReader(fh) if row.get("id")}


def cell(s: str) -> str:
    return str(s).replace("|", "/")


def pct(x) -> str:
    return "–" if x is None else f"{x:.0%}"


# ---------------------------------------------------------------- check

def cmd_check(a) -> int:
    problems, notes = [], []
    try:
        f = Feed()
    except (OSError, tomllib.TOMLDecodeError, KeyError) as e:
        print(f"Cannot load the feed: {e!r}")
        return 1
    inv = f.inventory()
    gaps = gap_rows()
    ids = Counter(f.order)
    problems += [f"Duplicate topic id {i}" for i, n in ids.items() if n > 1]
    for tid, t in f.topics.items():
        if t["d"] not in f.domains:
            problems.append(f"{tid}: unknown domain {t['d']}")
        if not t.get("kw"):
            problems.append(f"{tid}: no kw")
        for i in t.get("ev", []):
            if i not in inv:
                problems.append(f"{tid}: evidence item {i} is not in the inventory")
        if t.get("g") and t["g"] not in gaps:
            problems.append(f"{tid}: gap {t['g']} is not in the gap tracker")
    for d in f.domains:
        if d not in f.actions:
            problems.append(f"domain {d} has no action line")
    sids = Counter(s["id"] for s in f.sources)
    problems += [f"Duplicate source id {i}" for i, n in sids.items() if n > 1]
    for s in f.sources:
        sid = s["id"]
        for k in ("title", "kind", "weight", "track", "added"):
            if k not in s:
                problems.append(f"{sid}: missing {k}")
        if s.get("kind") not in KINDS:
            problems.append(f"{sid}: unknown kind {s.get('kind')}")
        if s.get("track") not in set(f.tracks) | {"general"}:
            problems.append(f"{sid}: unknown track {s.get('track')}")
        if s.get("file") and not (ROOT / s["file"]).exists():
            notes.append(f"{sid}: file {s['file']} not found (moved?)")
        if s.get("raw") and not (FEED / s["raw"]).exists():
            problems.append(f"{sid}: raw text {s['raw']} is missing (run intake)")
        seen = set()
        for n, q in enumerate(s["q"], 1):
            where = f"{sid} #{n}"
            if not q.get("t"):
                problems.append(f"{where}: no text")
            if not q.get("tp"):
                problems.append(f"{where}: no topic ({q.get('t', '')[:50]}). Map it, or add a topic")
            for tp in q.get("tp", []):
                if tp not in f.topics:
                    problems.append(f"{where}: unknown topic {tp}")
            if q["r"] and q["r"] not in ROUNDS:
                problems.append(f"{where}: unknown round {q['r']}")
            if q["f"] not in FORMS:
                problems.append(f"{where}: unknown form {q['f']}")
            key = q.get("t", "").strip().lower()
            if key in seen:
                notes.append(f"{where}: repeats an earlier question in the same source")
            seen.add(key)
    for tid, r in f.ratings.items():
        if tid not in f.topics:
            problems.append(f"ratings: unknown topic {tid}")
        elif not 0 <= int(r.get("level", -1)) <= 3:
            problems.append(f"ratings: {tid} level must be 0 to 3")
    asked = f.demand()
    unused = [t for t in f.order if t not in asked]
    nq = sum(len(s["q"]) for s in f.sources)
    for n in notes:
        print("note:", n)
    if unused:
        shown = ", ".join(unused[:15]) + (f" and {len(unused) - 15} more" if len(unused) > 15 else "")
        print(f"note: {len(unused)} topics have no question yet: {shown}")
    print("\n".join(problems) or f"OK: {len(f.sources)} sources, {nq} questions, {len(f.topics)} topics ({len(asked)} asked).")
    return 1 if problems else 0


# ---------------------------------------------------------------- report

def topic_row(f: Feed, tid: str, dem: dict, mk: dict) -> str:
    t, d = f.topics[tid], dem[tid]
    own, st = f.own()[tid], f.study()[tid]
    r = f.rating(tid)
    return (f"| {cell(t['n'])} | {d['sources']} / {d['mentions']} | {own['label']} | {st['level'] and ('covered' if st['level'] == 2 else 'mentioned') or '–'} "
            f"| {'–' if r is None else r} | {pct(mk.get(tid))} | {t.get('g', '')} |")


def build_report(f: Feed) -> str:
    dem = f.demand()
    mk = f.market()
    nq = sum(len(s["q"]) for s in f.sources)
    out = ["# Interview question feed", "",
           f"Generated by `python tools/question_feed.py write` on {date.today().isoformat()}. Don't edit by hand: add sources to "
           "`questions.toml`, topics to `topics.toml`, ratings with `question_feed.py rate`, then rewrite.", "",
           f"**{len(f.sources)} sources, {nq} questions, {len(f.topics)} topics ({len(dem)} asked at least once).** "
           "Every source is someone else's account of what was asked: evidence of demand, never a promise of what you'll be asked.", "",
           "## How to read this", "",
           "- **Asked by**: sources / mentions. A source counts once however often it repeats a topic; reports and your own interviews weigh more than bare lists.",
           "- **Your work**: the best evidence-inventory item that touches the topic. `direct` is confirmed work from a job that is a real story for exactly this topic (or confirmed use of the technology); `adjacent` is confirmed work that touches it without being the same thing; `personal` is a confirmed personal or coursework item; "
           "`provisional` is unconfirmed or has little behind it; `bridge` is the same shape on a different technology; `practice only` is someone else's scenario. It is a candidate to build a story from, not a claim.",
           "- **Study**: whether the study pages in `06-interview-prep/` and `study/` (and any PDFs listed in topics.toml's settings) cover it (`covered` = one page mentions it 8 or more times, `mentioned` = any page names it). That is mentions, not mastery.",
           "- **Rating**: your own, set with `question_feed.py rate <topic> <0-3>` (0 untouched, 1 can name it, 2 can explain it, 3 can defend it under follow-ups). Unrated shows `–` and counts as 0.",
           "- **Postings**: the share of the harvested in-scope postings whose must-haves or tech stack name the topic's technology; blank where the topic is a concept, not a technology.",
           "- **Gap**: the gap-tracker row the topic belongs to. A gap closes only through real work in the fact ledger. Preparing for an interview never changes what a resume may claim.", ""]
    ranked = f.ranked()
    out += ["## Prepare next, all tracks", "",
            "Priority = demand x gap (formula in the tool's header). Highest first.", "",
            "| # | Topic | Domain | Asked by | Your work | Study | Rating | Postings | What to do |", "| ---: | --- | --- | ---: | --- | --- | ---: | ---: | --- |"]
    for n, r in enumerate(ranked[:25], 1):
        tid = r["id"]
        st = f.study()[tid]["level"]
        rt = f.rating(tid)
        out.append(f"| {n} | {cell(r['topic']['n'])} | {f.domains[r['topic']['d']]} | {r['demand']['sources']} / {r['demand']['mentions']} | {f.own()[tid]['label']} "
                   f"| {'–' if not st else 'covered' if st == 2 else 'mentioned'} | {'–' if rt is None else rt} | {pct(mk.get(tid))} | {cell(f.action(tid))} |")
    out.append("")
    out += ["## By resume track", "", "Same ranking, using only the sources that serve each track (plus any marked general).", ""]
    for tr, label in f.tracks.items():
        rows = f.ranked(tr)[:10]
        out += [f"### {label}", "", "| # | Topic | Asked by | Your work | Rating |", "| ---: | --- | ---: | --- | ---: |"]
        for n, r in enumerate(rows, 1):
            rt = f.rating(r["id"])
            out.append(f"| {n} | {cell(r['topic']['n'])} | {r['demand']['sources']} / {r['demand']['mentions']} | {f.own()[r['id']]['label']} | {'–' if rt is None else rt} |")
        out.append("")
    out += ["## What each kind of round asks", "", "Most-mentioned topics by round type (signals excluded from the round tables).", ""]
    by_round = defaultdict(Counter)
    for s in f.sources:
        for q in s["q"]:
            if q["r"] and q["r"] != "sig" and q["f"] not in SKIP_FORMS:
                for tp in q["tp"]:
                    by_round[q["r"]][tp] += 1
    out += ["| Round | Questions | Most asked topics |", "| --- | ---: | --- |"]
    for code, label in ROUNDS.items():
        if code == "sig" or not by_round[code]:
            continue
        nqr = sum(1 for s in f.sources for q in s["q"] if q["r"] == code and q["f"] not in SKIP_FORMS)
        top = ", ".join(f"{f.topics[t]['n'].split(':')[0]} ({n})" for t, n in by_round[code].most_common(6))
        out.append(f"| {label} | {nqr} | {cell(top)} |")
    out.append("")
    forms = Counter(q["f"] for s in f.sources for q in s["q"])
    out += ["Question forms across all sources: " + ", ".join(f"{k} {v}" for k, v in forms.most_common()) + ".", ""]
    out += ["## Everything by domain", ""]
    for dk, dn in f.domains.items():
        tids = [t for t in f.order if f.topics[t]["d"] == dk and t in dem]
        if not tids:
            continue
        tids.sort(key=lambda t: -dem[t]["score"])
        out += [f"### {dn}", "", "| Topic | Asked by | Your work | Study | Rating | Postings | Gap |", "| --- | ---: | --- | --- | ---: | ---: | --- |"]
        out += [topic_row(f, t, dem, mk) for t in tids]
        out.append("")
    unused = [f"{f.topics[t]['n']} (`{t}`)" for t in f.order if t not in dem]
    if unused:
        out += ["## Topics nobody has asked about yet", "", "In the taxonomy, no question maps to them. They stay so a future source can land somewhere.", ""] + [f"- {u}" for u in unused] + [""]
    out += ["## Sources", "", "| ID | Source | Kind | Weight | Track | Company | Level | Added | Questions |", "| --- | --- | --- | ---: | --- | --- | --- | --- | ---: |"]
    for s in f.sources:
        out.append(f"| {s['id']} | {cell(s['title'])} | {s['kind']} | {s['weight']} | {s['track']} | {s.get('company', '')} | {cell(s.get('level', ''))} | {s['added']} | {len(s['q'])} |")
    out.append("")
    if "_error" in mk:
        out += [f"_Postings column unavailable: {mk['_error']}_", ""]
    elif "_n" in mk:
        out += [f"_Postings column: {mk['_n']} harvested postings after the same title, seniority, work-authorization and contract filters as `upskill-priority.md` (that file keeps only those with a recognised must-have, so its count is a little lower)._", ""]
    return "\n".join(out)


def cmd_write(a) -> int:
    if cmd_check(a):
        return 1
    f = Feed()
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(build_report(f), encoding="utf-8", newline="\n")
    print(f"Wrote {REPORT.relative_to(ROOT)}")
    return 0


# ---------------------------------------------------------------- next, show, drill

def cmd_next(a) -> int:
    f = Feed()
    rows = f.ranked(a.track)[: a.n]
    print(f"Prepare next ({a.track or 'all tracks'}); demand x gap\n")
    for n, r in enumerate(rows, 1):
        tid, t = r["id"], r["topic"]
        own, st, rt = f.own()[tid], f.study()[tid]["level"], f.rating(tid)
        print(f"{n:>2}. {t['n']}  [{tid}]")
        print(f"    asked by {r['demand']['sources']} sources / {r['demand']['mentions']} mentions | work: {own['label']} | study: {['none', 'mentioned', 'covered'][st]} | "
              f"rating: {'unrated' if rt is None else rt} | priority {r['priority']:.1f}")
        print(f"    -> {f.action(tid)}")
    return 0


def resolve(f: Feed, key: str) -> list[str]:
    if key in f.topics:
        return [key]
    if key in f.domains:
        return [t for t in f.order if f.topics[t]["d"] == key]
    return [t for t, _ in suggest(f, key, 3)]


def edges_for(ev_ids: list[str]) -> list[str]:
    if not GRAPH.exists() or not ev_ids:
        return []
    g = tomllib.loads(GRAPH.read_text(encoding="utf-8"))
    titles = {n["id"]: n.get("title", n["id"]) for n in g.get("node", [])}
    return [f"{titles.get(e['from'], e['from'])} ({e['type']}) -> {e['to']}" for e in g.get("edge", []) if e["to"] in ev_ids]


def cmd_show(a) -> int:
    f = Feed()
    key = " ".join(a.what)
    tids = resolve(f, key)
    if not tids:
        print(f"Nothing matches '{key}'. Topic ids: {', '.join(f.order[:12])}...; domains: {', '.join(f.domains)}")
        return 1
    if key in f.domains:
        dem = f.demand()
        print(f"{f.domains[key]}\n")
        for t in sorted(tids, key=lambda t: -dem.get(t, {"score": 0})["score"]):
            d = dem.get(t, {"sources": 0, "mentions": 0})
            print(f"- {f.topics[t]['n']}  [{t}]  {d['sources']} sources / {d['mentions']} mentions, work: {f.own()[t]['label']}")
        return 0
    inv, gaps, dem = f.inventory(), gap_rows(), f.demand()
    for tid in tids:
        t, own, st = f.topics[tid], f.own()[tid], f.study()[tid]
        d = dem.get(tid, {"sources": 0, "mentions": 0, "by": {}})
        pts, conf, op, sp = f.readiness(tid)
        rt = f.rating(tid)
        print(f"## {t['n']}  [{tid}]  ({f.domains[t['d']]})")
        print(f"Asked by {d['sources']} sources / {d['mentions']} mentions. Readiness {pts}/10 (rating {'unrated' if rt is None else rt}, work {own['label']}, study {sp}).")
        if f.ratings.get(tid, {}).get("note"):
            print(f"Your note: {f.ratings[tid]['note']}")
        print("\nQuestions:")
        for s in f.sources:
            for q in s["q"]:
                if tid in q["tp"]:
                    print(f"- [{s['id']}{' ' + q['r'] if q['r'] else ''}, {q['f']}] {q['t']}")
        print("\nYour work (candidates, read the item and the knowledge base before telling a story):")
        for i, lb in own["items"]:
            print(f"- {i} [{lb}] {inv[i]['title']}")
        if not own["items"]:
            print("- none recorded")
        if own["bridge"]:
            fam = own["bridge"]
            print(f"\nBridge ({fam['name']}): {fam['same']}\n  differs: {fam['differs']}\n  say: {fam['say']}\n  earns it: {fam['earn']} (about {fam['hours']} h)")
        if t.get("note"):
            print(f"\nNote: {t['note']}")
        if t.get("g"):
            print(f"\nGap {t['g']}: {gaps.get(t['g'], '')}")
        print("\nStudy pages that mention it:")
        for name, h in sorted(st["files"].items(), key=lambda x: -x[1])[:6]:
            print(f"- {name} ({h})")
        if not st["files"]:
            print("- none")
        edges = edges_for([i for i, _ in own["items"]])
        if edges:
            print("\nOutside ideas linked to those work items (approach graph):")
            print("\n".join(f"- {e}" for e in edges[:6]))
        mk = f.market().get(tid)
        if mk is not None:
            print(f"\nPostings that name {', '.join(t['terms'])}: {mk:.0%}")
        print(f"\nNext: {f.action(tid)}")
        print(f"Practice: python tools/question_feed.py drill --topic {tid}   |   story search: python tools/evidence_scan.py ask \"{t['n']}\"\n")
    return 0


def cmd_drill(a) -> int:
    f = Feed()
    prio = {r["id"]: r["priority"] for r in f.ranked(a.track)}
    pool = []
    for s in f.sources:
        if a.track and s["track"] not in (a.track, "general"):
            continue
        for q in s["q"]:
            if q["f"] in SKIP_FORMS and not a.all:
                continue
            if a.topic and a.topic not in q["tp"]:
                continue
            if a.domain and not any(f.topics[t]["d"] == a.domain for t in q["tp"]):
                continue
            pool.append((q, s, max(prio.get(t, 0) for t in q["tp"]) + 0.05))
    if not pool:
        print("No questions match. Topic-list and signal items are skipped unless you pass --all.")
        return 1
    rng = random.Random(a.seed)
    picked = []
    pool_w = list(pool)
    for _ in range(min(a.n, len(pool_w))):
        i = rng.choices(range(len(pool_w)), weights=[w for _, _, w in pool_w])[0]
        picked.append(pool_w.pop(i))
    inv = f.inventory()
    print(f"# Drill: {len(picked)} questions, weighted toward your biggest gaps\n")
    for n, (q, s, _) in enumerate(picked, 1):
        print(f"{n}. {q['t']}")
        print(f"   {s['id']}{' · ' + q['r'] if q['r'] else ''} · {q['f']} · topics: {', '.join(q['tp'])}")
        best: dict = {}
        for tp in q["tp"]:
            for i, lb in f.own()[tp]["items"]:
                if lb in ("direct", "adjacent", "provisional", "personal") and OWN_ORDER.index(lb) < OWN_ORDER.index(best.get(i, "none")):
                    best[i] = lb
        if best:
            print(f"   your work to draw on: {', '.join(f'{i} [{lb}]' for i, lb in best.items())}")
        else:
            print("   your work: none recorded, so answer from the concept and say what you'd do")
        for tp in q["tp"]:
            note = f.topics[tp].get("note", "")
            if re.search(r"Never|[Cc]heck|[Cc]onfirm|[Rr]ead it|not [a-z ]*claim|practice only", note):
                print(f"   careful ({tp}): {note[:170]}")
    print("\nAfter answering, rate what you could do: python tools/question_feed.py rate <topic> <0-3>")
    return 0


def cmd_classify(a) -> int:
    f = Feed()
    text = " ".join(a.text)
    res = suggest(f, text, 5)
    if not res:
        print("No topic matches. Add a topic to topics.toml, or widen a topic's kw.")
        return 1
    for tid, h in res:
        print(f"{tid}  ({f.topics[tid]['n']})  [{h} keyword hit{'s' if h > 1 else ''}]")
    return 0


def cmd_rate(a) -> int:
    f = Feed()
    if a.topic not in f.topics:
        print(f"Unknown topic {a.topic}")
        return 1
    f.ratings[a.topic] = {"level": a.level, "date": date.today().isoformat(), "note": " ".join(a.note)}
    lines = ["# Your own ratings, one per topic (0 untouched, 1 can name it, 2 can explain it, 3 can defend it under follow-ups).",
             "# Set with: python tools/question_feed.py rate <topic> <0-3> [note]. Re-rate after a drill, a mock or a real interview.", ""]
    for tid in sorted(f.ratings):
        r = f.ratings[tid]
        lines += [f"[rate.{tid}]", f"level = {int(r['level'])}", f'date = "{r.get("date", "")}"', f'note = "{str(r.get("note", "")).replace(chr(34), chr(39))}"', ""]
    RATINGS.parent.mkdir(parents=True, exist_ok=True)
    RATINGS.write_text("\n".join(lines), encoding="utf-8", newline="\n")
    print(f"{a.topic}: {a.level} ({RATING_WORDS[a.level]})")
    return 0


# ---------------------------------------------------------------- intake

def docx_text(p: Path) -> str:
    w = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
    root = ET.fromstring(zipfile.ZipFile(p).read("word/document.xml"))
    out = []
    for el in root.find(w + "body"):
        if el.tag == w + "p":
            t = "".join(x.text or "" for x in el.iter(w + "t")).strip()
            if t:
                out.append(t)
        elif el.tag == w + "tbl":
            for tr in el.iter(w + "tr"):
                out.append(" | ".join(" ".join("".join(x.text or "" for x in p_.iter(w + "t")) for p_ in tc.iter(w + "p")).strip() for tc in tr.findall(w + "tc")))
    return "\n".join(out)


def segments(text: str) -> list[str]:
    text = unicodedata.normalize("NFKC", text)   # turns mathematical bold letters into plain ones
    text = re.sub(r"[ㆍ•🔹▪◦]", "\n", text)
    text = re.sub(r"(?<=[?.:)\]a-zA-Z])\s*(?=\d{1,2}[.)]\s?[A-Z])", "\n", text)
    text = re.sub(r"(?<=\S)-\s(?=[A-Z])", "\n- ", text)
    text = re.sub(r"(?<=\S)\s+(?=(?:Round|Prelim|Preliminary)\s*\d?)", "\n", text)
    out = []
    for line in text.splitlines():
        line = re.sub(r"^\s*(?:\d{1,2}[.)]|-)\s*", "", line).strip()
        if len(line) >= 8:
            out.append(line)
    return out


def cmd_intake(a) -> int:
    p = Path(a.file)
    if not p.is_absolute():
        p = ROOT / a.file
    if not p.exists():
        print(f"Not found: {p}")
        return 1
    ext = p.suffix.lower()
    if ext == ".docx":
        text = docx_text(p)
    elif ext in (".txt", ".md"):
        text = p.read_text(encoding="utf-8", errors="ignore")
    elif ext == ".pdf":
        text = pdf_text(p)
        if not text:
            print("pdftotext failed. Paste the text into a .txt file and intake that.")
            return 1
    else:
        print(f"Can't read {ext} files. Paste the text into a .txt file and intake that.")
        return 1
    text = unicodedata.normalize("NFKC", text)
    slug = re.sub(r"[^a-z0-9]+", "-", p.stem.lower()).strip("-")
    RAW.mkdir(parents=True, exist_ok=True)
    out = RAW / f"{date.today().isoformat()}-{slug}.txt"
    out.write_text(text, encoding="utf-8", newline="\n")
    f = Feed()
    nxt = max((int(s["id"][1:]) for s in f.sources), default=0) + 1
    segs = segments(text)
    print(f"Saved {out.relative_to(ROOT)} ({len(text)} characters). Next source id: S{nxt:02d}\n")
    print("Candidate lines with suggested topics (a starting point; read the raw text, split what's merged, skip what isn't a question):\n")
    for n, s in enumerate(segs, 1):
        sug = ", ".join(t for t, _ in suggest(f, s, 3)) or "NO TOPIC"
        print(f"{n:>3}. {s[:140]}\n     -> {sug}")
    print(f"\nNext: add [[source]] id = \"S{nxt:02d}\" to questions.toml (kind, weight, track, raw = \"raw/{out.name}\", note), "
          "one record per question, new topics to topics.toml, then `check` and `write`. Images in the file aren't extracted: read them and add their questions by hand.")
    return 0


def cmd_inbox(a) -> int:
    f = Feed()
    known = {Path(s["file"]).name for s in f.sources if s.get("file")} | set(f.ignore)
    new = [p for p in sorted(DOCS.iterdir()) if p.is_file() and p.name not in known and not p.name.startswith("~$")] if DOCS.exists() else []
    if not new:
        print("Every file in 00-inbox is a source or on the ignore list.")
        return 0
    print("In 00-inbox but not a source yet (add to `ignore` in questions.toml if it holds no questions):\n")
    for p in new:
        print(f"- {p.name}")
    return 0


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("check").set_defaults(fn=cmd_check)
    sub.add_parser("write").set_defaults(fn=cmd_write)
    n = sub.add_parser("next")
    n.add_argument("--track")
    n.add_argument("-n", type=int, default=20)
    n.set_defaults(fn=cmd_next)
    s = sub.add_parser("show")
    s.add_argument("what", nargs="+")
    s.set_defaults(fn=cmd_show)
    d = sub.add_parser("drill")
    d.add_argument("--track")
    d.add_argument("--domain")
    d.add_argument("--topic")
    d.add_argument("--all", action="store_true", help="include topic-list and signal items")
    d.add_argument("-n", type=int, default=10)
    d.add_argument("--seed", type=int)
    d.set_defaults(fn=cmd_drill)
    c = sub.add_parser("classify")
    c.add_argument("text", nargs="+")
    c.set_defaults(fn=cmd_classify)
    r = sub.add_parser("rate")
    r.add_argument("topic")
    r.add_argument("level", type=int, choices=[0, 1, 2, 3])
    r.add_argument("note", nargs="*")
    r.set_defaults(fn=cmd_rate)
    i = sub.add_parser("intake")
    i.add_argument("file")
    i.set_defaults(fn=cmd_intake)
    sub.add_parser("inbox").set_defaults(fn=cmd_inbox)
    a = p.parse_args()
    return a.fn(a)


if __name__ == "__main__":
    sys.exit(main())
