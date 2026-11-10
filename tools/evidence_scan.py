#!/usr/bin/env python3
"""Evidence scan: nothing the candidate has done stays hidden because a session judged it irrelevant.

Finding and ranking are separate steps. This tool does the finding: it reads the whole of
01-career-facts/evidence-inventory.toml against a job posting or an interview question, lists every match,
and lists what it didn't match too. Ranking happens afterwards, by the candidate or a session, with the full
list in view. It also reports every point where an ask diverges from the record, using
05-upskilling/tech-bridges.toml for "same shape, different tech" cases. Rules: framework/evidence-scan.md.

    python tools/evidence_scan.py check                  every ledger fact and KB heading is covered; every tech is sourced
    python tools/evidence_scan.py scan <company>_<role>  writes evidence-scan.md in the application folder
    python tools/evidence_scan.py scan --jd file.txt     prints the report
    python tools/evidence_scan.py scan --harvest <key>   same, for a harvested posting
    python tools/evidence_scan.py ask "<question>"       every item for an interview question
    python tools/evidence_scan.py matrix                 writes 06-interview-prep/story-matrix.md
    python tools/evidence_scan.py bridges                writes 05-upskilling/tech-bridges.md
    python tools/evidence_scan.py market                 writes 05-upskilling/upskill-priority.md

Tiers: 1 direct (confirmed item), 2 provisional or open, 3 bridge (same family, different tech), 4 missing.
Planned projects and colleagues' scenarios never count as evidence. Coverage numbers are term matching, not a
fit score: the fit gate in framework/fit-framework.md stays a judgement made on the whole posting.

Start the two data files from templates/evidence-inventory.example.toml and templates/tech-bridges.example.toml.
"""

import argparse
import csv
import glob
import json
import re
import statistics
import sys
import tomllib
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import resume_check as rc   # noqa: E402

ROOT = rc.ROOT
FACTS = ROOT / "01-career-facts"
INVENTORY = FACTS / "evidence-inventory.toml"
LEDGER = FACTS / "fact-ledger.md"
KB_GLOB = str(FACTS / "knowledge-base" / "*.md")
PROFILE_FILES = [FACTS / "profile.md", FACTS / "skills.md"]
BRIDGES = ROOT / "05-upskilling" / "tech-bridges.toml"
BRIDGES_MD = ROOT / "05-upskilling" / "tech-bridges.md"
MATRIX_MD = ROOT / "06-interview-prep" / "story-matrix.md"
PRIORITY_MD = ROOT / "05-upskilling" / "upskill-priority.md"
HARVEST = rc.HARVEST_POSTINGS.parent / "details"
INDEX_CSV = rc.HARVEST_POSTINGS.parent / "index.csv"

TIER_NAME = {1: "direct", 2: "provisional", 3: "bridge", 4: "missing"}
NOT_EVIDENCE = ("planned", "practice")
CASELESS = {"Java", "Python", "Kafka", "Docker", "Linux", "Oracle", "Redis", "Jenkins", "Terraform", "Git", "AWS", "SQL"}
ANY_OF = re.compile(r"\bor\b|\beither\b|such as|e\.g\.|\blike\b|similar|equivalent", re.I)
COMMON_CAPS = re.compile(r"^(I|We|You|Our|The|This|Strong|Experience|Knowledge|Proficiency|Ability|Bachelor|Master|Degree|English|Must|Nice"
                         r"|Familiarity|Understanding|Excellent|Proven|Hands-on|Skills?|Required|Preferred|Senior|Work|Team|Teams|AI|IT|CS|API|APIs|Monday|Friday)\b")
YEARS = re.compile(r"(\d{1,2})\s*\+?\s*(?:(?:-|–|to)\s*\d{1,2}\s*)?\+?\s*years?", re.I)
ROLE_FAMILIES = [   # first match wins: narrow titles before the generic ones
    ("Forward deployed", r"forward.?deployed|\bfde\b"),
    ("Application security", r"security|appsec|devsecops"),
    ("SRE and production support", r"site reliability|\bsre\b|production support|application support|support engineer|devops|production engineer"),
    ("Developer productivity and internal tools", r"developer (productivity|experience|tools)|internal tools|platform engineer|build engineer|release engineer|tooling"),
    ("Integration and solutions", r"integration|solutions? (engineer|developer)|implementation|middleware|customer engineer|api developer"),
    ("AI engineering", r"\bai\b|\bml\b|machine learning|\bllm|gen ?ai|generative|agent|applied ai"),
    ("Data engineering", r"data engineer|\betl\b|data platform"),
    ("Full stack", r"full.?stack"),
    ("Backend", r"java|back.?end|\.net|golang|\bgo\b|python developer|node"),
    ("General software", r"software|developer|programmer"),
]
NOT_ROLE = re.compile(r"electrical|mechanical|civil|manager|director|scientist|sales|recruit|designer|intern\b|co-?op"
                      r"|student|technician|\bhead of\b|\bvp\b|in test|\bqa\b|quality assurance|analyst", re.I)


class Evidence:
    def __init__(self, inventory: Path = INVENTORY, bridges: Path = BRIDGES):
        if not inventory.is_file():
            sys.exit(f"no {inventory}; start it from templates/evidence-inventory.example.toml (framework/evidence-scan.md)")
        inv = tomllib.loads(inventory.read_text(encoding="utf-8"))
        self.items = inv.get("item", [])
        for it in self.items:
            for k in ("tech", "does", "shows", "refs", "kb"):
                it.setdefault(k, [])
            for k in ("resume", "note"):
                it.setdefault(k, "")
        self.competencies = inv.get("competencies", {})
        self.skip = {"facts": [], "headings": []} | inv.get("skip", {})
        self.settings = inv.get("settings", {})
        self.years_total = int(self.settings.get("years_total", 0))
        self.gates = [(re.compile(g["pattern"], re.I), g["message"]) for g in self.settings.get("gates", [])]
        self.domain = re.compile(self.settings["domain"], re.I) if self.settings.get("domain") else None
        self.excluded_auth = set(self.settings.get("exclude_work_auth", []))
        br = tomllib.loads(bridges.read_text(encoding="utf-8")) if bridges.is_file() else {}
        self.families, self.projects = br.get("family", []), br.get("project", [])
        self.alias = {a.lower(): k for k, al in rc.ALIASES.items() for a in al if a.lower() != k.lower()}
        for keep in self.settings.get("keep_apart", []):   # e.g. "scrum" when only Agile is on record
            self.alias.pop(keep.lower(), None)
        self.alias.update({a.lower(): k for k, al in inv.get("synonyms", {}).items() for a in al if a.lower() != k.lower()})
        self.written = {}
        self.by_term = defaultdict(list)
        for it in self.items:
            for t in it["tech"] + it["does"]:
                self.by_term[self.canon(t)].append(it)
        self.family_of = {self.canon(t): f for f in self.families for t in f["asked"]}
        try:
            market, _ = rc.market_terms(3)
        except Exception:   # noqa: BLE001 - no saved postings yet
            market = Counter()
        self.market = {self.canon(t) for t in market if len(t) > 1 and t.lower() not in rc.NOT_SKILLS}
        spellings = set(self.alias) | {t.lower() for t in self.by_term} | {t.lower() for t in self.family_of}
        spellings |= {t.lower() for t in self.market}
        self.tech = {self.canon(t) for it in self.items for t in it["tech"]} | set(self.family_of) | self.market
        written = {}
        for t in list(rc.ALIASES) + [x for al in inv.get("synonyms", {}).values() for x in al] + list(inv.get("synonyms", {})) \
                + list(self.by_term) + list(self.family_of) + list(self.market) \
                + [x for f in self.families for x in f["asked"]]:
            written.setdefault(t.lower(), t)
        self.spelled = spellings
        self.patterns = []
        for low in sorted(spellings, key=len, reverse=True):   # longest first: "Spring Security" before "Spring"
            t = written.get(low, low)
            rx = rc.term_regex(t)
            if t in CASELESS:
                rx = re.compile(rx.pattern, re.I)
            self.patterns.append((low, rx, self.canon(t)))

    def canon(self, term: str) -> str:
        seen = set()
        while term.lower() in self.alias and term.lower() not in seen:
            seen.add(term.lower())
            term = self.alias[term.lower()]
        return self.written.setdefault(term.lower(), term)   # "Generative AI" and "generative AI" are one term

    def terms_in(self, text: str) -> set[str]:
        found, rest = set(), text
        for separate in (False, True):   # "CI/CD" whole first, then "Agile/Scrum" as two terms
            if separate:
                rest = re.sub(r"(?<=[\w+#])/(?=\w)", " / ", rest)
            low = rest.lower()
            for spelling, rx, canon in self.patterns:
                if spelling not in low or (not separate and "/" not in spelling):
                    continue
                if rx.search(rest):
                    found.add(canon)
                    rest = rx.sub(lambda m: " " * len(m.group()), rest)
                    low = rest.lower()
        return found

    def unknown_names(self, line: str, terms: set[str]) -> list[str]:
        """Product or domain names the scan has no entry for: a vendor product, an in-house tool."""
        known = {t.lower() for t in terms}
        names = []
        for m in re.finditer(r"(?<![.:]\s)(?<!^)\b[A-Z][\w+#.-]*(?:\s+[A-Z][\w+#.-]*)*", line):
            n = m.group().rstrip(".")
            if n.lower() not in known and n.lower() not in self.spelled and not COMMON_CAPS.search(n) and self.terms_in(n) == set():
                names.append(n)
        return names

    def competencies_in(self, text: str) -> list[str]:
        low = text.lower()
        return [c for c, words in self.competencies.items() if any(w in low for w in words)]

    def tier(self, term: str) -> int:
        items = [i for i in self.by_term.get(term, []) if i["status"] not in NOT_EVIDENCE]
        if any(i["status"] == "confirmed" and i["kind"] not in ("project", "education") for i in items):
            return 1
        if items:
            return 2
        fam = self.family_of.get(term)
        return 3 if fam and fam["have"] else 4

    def items_for(self, term: str) -> list[dict]:
        return self.by_term.get(term, [])

    def open_ids(self, term: str, open_facts: set[str]) -> list[str]:
        return sorted({r for i in self.items_for(term) for r in i["refs"] if r in open_facts})


def ledger_statuses(text: str) -> dict[str, str]:
    out, cur = {}, None
    for line in text.splitlines():
        m = re.match(r"^###\s+(F-\d+)\b", line)
        if m:
            cur = m.group(1)
            out[cur] = ""
            continue
        s = re.match(r"^-\s*\*\*Status:\*\*\s*`?([a-z]+)", line)
        if s and cur and not out[cur]:
            out[cur] = s.group(1)
    return out


def item_line(it: dict) -> str:
    tag = {"confirmed": "", "practice": " [someone else's, practice only]", "planned": " [planned]"}.get(it["status"], f" [{it['status']}]")
    return f"`{it['id']}` {it['title']}{tag}"


def requirement_lines(text: str) -> list[str]:
    lines = []
    for raw in text.splitlines():
        line = re.sub(r"^[\s•·*\-–—•]+", "", raw).strip()
        if len(line) > 240:
            lines += [s.strip() for s in re.split(r"(?<=[.;])\s+", line) if s.strip()]
        elif line:
            lines.append(line)
    return lines


def resume_text(tex: Path) -> str:
    return re.sub(r"\s+", " ", rc.detex(tex.read_text(encoding="utf-8"))).lower() if tex.exists() else ""


def divergence_advice(ev: Evidence, term: str, t: int, open_facts: set[str]) -> str:
    fam = ev.family_of.get(term)
    earn = f"To earn it: {fam['earn']} (about {fam['hours']}h)." if fam else ""
    if t == 2:
        ids = ev.open_ids(term, open_facts)
        items = "; ".join(i["id"] for i in ev.items_for(term) if i["status"] not in NOT_EVIDENCE)
        return f"Coursework, a personal project, or not confirmed ({items}). {'Answer ' + ', '.join(ids) + '. ' if ids else ''}" + earn
    if t == 3:
        return f"**Same shape:** {fam['same']}. **Differs:** {fam['differs']}. **Say:** \"{fam['say']}\" " \
               f"**Earn:** {fam['earn']} (about {fam['hours']}h)."
    if fam:
        return f"Nothing on record behind this. **Say:** \"{fam['say']}\" **Earn:** {fam['earn']} (about {fam['hours']}h)."
    return ("Nothing on record behind this and no bridge recorded. Ask whether it was done without being written down; "
            "if not, build it or leave it visible.")


def scan_report(ev: Evidence, title: str, text: str, resume: str, open_facts: set[str] | None = None) -> tuple[str, dict]:
    open_facts = open_facts or set()
    lines = requirement_lines(text)
    mapped, unread, gates, soft, names = [], [], [], [], Counter()
    tiers: dict[str, int] = {}
    seen = set()
    hits: dict[str, set[str]] = defaultdict(set)
    for line in lines:
        terms = ev.terms_in(line)
        comps = ev.competencies_in(line)
        for rx, msg in ev.gates:
            if rx.search(line):
                gates.append((line, msg))
        m = YEARS.search(line)
        if m and ev.years_total and int(m.group(1)) > ev.years_total:
            gates.append((line, f"Asks for {m.group(1)}+ years; the total on record is about {ev.years_total}."))
        names.update(ev.unknown_names(line, terms))
        if not terms and not comps:
            if len(line) >= 30:
                unread.append(line)
            continue
        if terms and not terms & ev.tech and all(ev.tier(t) == 1 for t in terms):
            soft.append(line)
        for t in terms:
            tiers[t] = ev.tier(t)
            for it in ev.items_for(t):
                seen.add(it["id"])
                hits[it["id"]].add(t)
        for c in comps:
            for it in ev.items:
                if c in it["shows"]:
                    seen.add(it["id"])
                    hits[it["id"]].add(c)
        mapped.append((line, terms, comps))

    by = defaultdict(list)
    for t, n in sorted(tiers.items(), key=lambda x: x[0].lower()):
        by[n].append(t)
    out = [f"# Evidence scan: {title}", "",
           "Generated by `tools/evidence_scan.py`. The whole inventory was read; nothing below is a ranking.", "",
           f"Terms found: {len(tiers)}. Direct {len(by[1])}, provisional {len(by[2])}, same shape but different tech "
           f"{len(by[3])}, missing {len(by[4])}. Items matched: {len(seen)} of {len(ev.items)}.", "",
           "## Where this posting diverges from the record", "",
           "For each one, in order: reword or bridge; ask (it may be real work that was never written down); upskill; "
           "or leave it visible.", ""]
    if gates:
        out += ["### Gates", ""] + [f"- {msg} Posting: \"{line[:160]}\"" for line, msg in gates] + [""]
    for n, head in [(2, "Provisional or open"), (3, "Same shape, different tech"), (4, "Missing")]:
        if by[n]:
            out += [f"### {head}", ""] + [f"- **{t}:** {divergence_advice(ev, t, n, open_facts)}" for t in by[n]] + [""]
    if names:
        out += ["### Names the scan doesn't know", "", "Products, domains or tools with no inventory entry. Any of these could be a real requirement: "
                + ", ".join(sorted(names, key=str.lower)) + ".", ""]
    if soft:
        out += ["### Matched only on a general word", "", "No named technology here, so \"direct\" may mean nothing more than a shared word (\"validation\", \"finance\"). Judge each one.", ""]
        out += [f"- {u[:200]}" for u in soft] + [""]
    if unread:
        out += ["### Read these yourself", "", "No known term or competency, so the scan can't judge them. A requirement could be hiding here.", ""]
        out += [f"- {u[:200]}" for u in unread] + [""]
    out += ["A scan finds candidates. It doesn't replace reading the posting: the **Cannot claim** list in `fit-analysis.md` is still written by hand, with this report beside it.", ""]

    out += ["## Requirement by requirement", "", "Every item that matched, in inventory order.", ""]
    order = {it["id"]: k for k, it in enumerate(ev.items)}
    by_id = {it["id"]: it for it in ev.items}
    for line, terms, comps in mapped:
        marks = ", ".join(f"{t} ({TIER_NAME[tiers[t]]})" for t in sorted(terms, key=str.lower))
        out.append(f"- **{line[:220]}**")
        if marks:
            out.append(f"  - Terms: {marks}")
        if comps:
            out.append(f"  - Behaviour: {', '.join(comps)}")
        ids = {i["id"] for t in terms for i in ev.items_for(t)} | {i["id"] for c in comps for i in ev.items if c in i["shows"]}
        for i in sorted(ids, key=order.get):
            out.append(f"  - {item_line(by_id[i])}")
    out.append("")

    held = [it for it in ev.items if it["id"] in seen and it["status"] not in NOT_EVIDENCE
            and not (it["resume"] and it["resume"].lower() in resume)]
    out += ["## Matched but not on this resume", "",
            "Each of these fits something in the posting and isn't on the resume. Decide each one; don't let it drop by default.", ""]
    for it in held:
        out.append(f"- {item_line(it)} (matches: {', '.join(sorted(hits[it['id']], key=str.lower))})")
        if it["note"]:
            out.append(f"  - {it['note']}")
    thin = [t for t in by[1] if len({i['id'] for i in ev.items_for(t) if i['status'] == 'confirmed'}) == 1
            and all(i["kind"] in ("skill", "project", "domain") for i in ev.items_for(t) if i["status"] == "confirmed")]
    if thin:
        out += ["", "## Thin evidence", "", "Direct, but resting on a single skill, project or domain item. Expect a follow-up question.", "",
                ", ".join(thin)]
    rest = [it for it in ev.items if it["id"] not in seen]
    out += ["", "## Not matched", "", "The rest of the inventory, so the matcher can be overruled.", ""]
    out += [f"- {item_line(it)}" for it in rest]
    return "\n".join(out) + "\n", {"tiers": {TIER_NAME[k]: len(v) for k, v in by.items()}, "matched": len(seen),
                                   "held": len(held), "unread": len(unread), "soft": len(soft), "unknown names": len(names), "gates": len(gates)}


def open_fact_ids() -> set[str]:
    return {f for f, s in ledger_statuses(LEDGER.read_text(encoding="utf-8")).items() if s == "open"} if LEDGER.exists() else set()


def cmd_scan(a) -> int:
    ev = Evidence()
    if a.harvest:
        d = json.loads((HARVEST / f"{a.harvest}.json").read_text(encoding="utf-8"))
        parts = [d.get("title") or ""] + d.get("responsibilities", []) + d.get("must_have", []) + d.get("nice_to_have", [])
        text, title, tex, dest = "\n".join(parts), f"{d.get('company')}, {d.get('title')}", rc.MASTER / "resume.tex", None
    elif a.jd:
        text, title, tex, dest = Path(a.jd).read_text(encoding="utf-8"), Path(a.jd).name, rc.MASTER / "resume.tex", None
    elif a.app:
        app = rc.APPS / a.app
        posting = app / "posting.md"
        if not posting.exists():
            sys.exit(f"no {posting}")
        text, title, tex, dest = rc.posting_body(posting.read_text(encoding="utf-8")), a.app, app / "resume.tex", app / "evidence-scan.md"
    else:
        sys.exit("give <company>_<role>, --jd FILE or --harvest KEY")
    report, stats = scan_report(ev, title, text, resume_text(tex), open_fact_ids())
    if dest:
        dest.write_text(report, encoding="utf-8")
        print(f"{dest}\n{stats}")
    else:
        print(report)
    return 0


def cmd_ask(a) -> int:
    ev = Evidence()
    comps, terms = ev.competencies_in(a.question), ev.terms_in(a.question)
    print(f"Competencies: {', '.join(comps) or 'none recognised, so read the whole list'}")
    print(f"Terms: {', '.join(sorted(terms)) or 'none'}\n")
    ids = {it["id"] for it in ev.items if set(it["shows"]) & set(comps)} | {i["id"] for t in terms for i in ev.items_for(t)}
    for head, want in [("Matched", True), ("Everything else (overrule me)", False)]:
        print(f"## {head}")
        for it in ev.items:
            if (it["id"] in ids) == want:
                print(f"- {item_line(it)}" + (f" | {', '.join(it['shows'])}" if want and it["shows"] else ""))
                if want and it["note"]:
                    print(f"    {it['note']}")
        print()
    return 0


def kb_headings() -> dict[str, str]:
    out = {}
    for f in glob.glob(KB_GLOB):
        for line in Path(f).read_text(encoding="utf-8").splitlines():
            m = re.match(r"#{2,4} (.+)", line)
            if m:
                out[m.group(1).strip()] = Path(f).name
    return out


def check_problems(ev: Evidence) -> tuple[list[str], int, int]:
    problems = []
    ledger = LEDGER.read_text(encoding="utf-8") if LEDGER.exists() else ""
    facts = re.findall(r"^### (F-\d+)", ledger, re.M)
    refs = {r for it in ev.items for r in it["refs"]}
    for f in facts:
        if f not in refs and f not in ev.skip["facts"]:
            problems.append(f"{f} has no inventory item")
    for r in sorted(refs):
        if r.startswith("F-") and r not in facts:
            problems.append(f"{r} is referenced but isn't in the ledger")
    heads = kb_headings()
    covered = {h for it in ev.items for h in it["kb"]} | set(ev.skip["headings"])
    for h, f in heads.items():
        if h not in covered:
            problems.append(f"KB heading has no item: \"{h}\" ({f})")
    for h in sorted(covered - set(heads)):
        problems.append(f"Inventory names a heading that doesn't exist: \"{h}\"")
    ids = Counter(it["id"] for it in ev.items)
    problems += [f"Duplicate id {i}" for i, n in ids.items() if n > 1]
    known = set(ev.competencies)
    problems += [f"{it['id']}: unknown competency {c}" for it in ev.items for c in it["shows"] if c not in known]
    sources = ledger + "".join(Path(f).read_text(encoding="utf-8") for f in glob.glob(KB_GLOB))
    sources += "".join(p.read_text(encoding="utf-8") for p in PROFILE_FILES if p.exists())
    low = sources.lower()
    for it in ev.items:
        if it["status"] in NOT_EVIDENCE:
            continue
        problems += [f"{it['id']}: tech \"{t}\" appears in no knowledge base, ledger, profile or skills file"
                     for t in it["tech"] if t.lower() not in low]
    return problems, len(facts), len(heads)


def cmd_check(a) -> int:
    ev = Evidence()
    problems, nf, nh = check_problems(ev)
    print("\n".join(problems) or f"OK: {len(ev.items)} items cover {nf} facts and {nh} headings.")
    return 1 if problems else 0


def harvest_postings(ev: Evidence) -> list[dict]:
    sponsor = {}
    if INDEX_CSV.exists():
        with INDEX_CSV.open(encoding="utf-8-sig", newline="") as f:
            for row in csv.DictReader(f):
                sponsor[row["key"]] = bool((row.get("sponsor") or "").strip())
    out = []
    for f in sorted(glob.glob(str(HARVEST / "*.json"))):
        try:
            d = json.loads(Path(f).read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            continue
        title = d.get("title") or ""
        if not d.get("is_posting", True) or not d.get("matches_listing", True) or not d.get("must_have") or NOT_ROLE.search(title):
            continue
        if (d.get("work_auth") or {}).get("label") in ev.excluded_auth:
            continue
        if (d.get("employment") or {}).get("value") not in ("permanent", "unclear", None):
            continue
        if (d.get("seniority") or {}).get("level") in ("manager", "principal"):
            continue
        if ev.years_total and ((d.get("seniority") or {}).get("years_min") or 0) > ev.years_total + 1:
            continue
        fam = next((name for name, rx in ROLE_FAMILIES if re.search(rx, title, re.I)), None)
        if not fam:
            continue
        d["role_family"], d["key"], d["sponsor"] = fam, Path(f).stem, sponsor.get(Path(f).stem, False)
        out.append(d)
    return out


def coverage(lines: list[tuple[set, bool]], known: set) -> float | None:
    scored = []
    for terms, any_of in lines:
        k = len(terms & known)
        scored.append(1.0 if any_of and k else k / len(terms))
    return sum(scored) / len(scored) if scored else None


def greedy(rows: list[dict], known: set, candidates: set, rounds: int, gate: float = 0.6) -> list[tuple[str, int, int]]:
    known, picked = set(known), []
    index = defaultdict(list)
    for r in rows:
        for t in r["all"] & candidates:
            index[t].append(r)
    open_rows = [r for r in rows if r["score"] is not None]
    passed = sum((coverage(r["lines"], known) or 0) >= gate for r in open_rows)
    for _ in range(rounds):
        best, gain = None, 0
        for t in sorted(candidates - known):
            g = 0
            for r in index[t]:
                was = coverage(r["lines"], known)
                if was is not None and was < gate <= coverage(r["lines"], known | {t}):
                    g += 1
            if g > gain:
                best, gain = t, g
        if not best:
            break
        known.add(best)
        passed += gain
        picked.append((best, gain, passed))
    return picked


def cmd_market(a) -> int:
    ev = Evidence()
    posts = harvest_postings(ev)
    rows, unread = [], 0
    for d in posts:
        lines = []
        for line in d["must_have"]:
            terms = (ev.terms_in(line) & ev.tech) if isinstance(line, str) else set()
            if terms:
                lines.append((terms, bool(ANY_OF.search(line))))
            else:
                unread += 1
        stack = set()
        for t in d.get("tech_stack") or []:
            if isinstance(t, str):
                stack |= ev.terms_in(t) & ev.tech
        rows.append({**d, "lines": lines, "stack": stack, "all": stack | {t for s, _ in lines for t in s}})
    every = {t for r in rows for t in r["all"]}
    tier = {t: ev.tier(t) for t in every}
    conf = {t for t, n in tier.items() if n == 1}
    prov = conf | {t for t, n in tier.items() if n == 2}
    for r in rows:
        r["score"], r["with_prov"] = coverage(r["lines"], conf), coverage(r["lines"], prov)
    rows = [r for r in rows if r["score"] is not None]
    if not rows:
        sys.exit(f"no usable harvested postings in {HARVEST} (run /harvest first)")

    def block(rs: list[dict]) -> dict:
        miss = Counter(t for r in rs for t in r["all"] if tier[t] > 1)
        return {"n": len(rs), "median": statistics.median(r["score"] for r in rs), "median_p": statistics.median(r["with_prov"] for r in rs),
                "gate": sum(r["score"] >= .6 for r in rs), "gate_p": sum(r["with_prov"] >= .6 for r in rs),
                "dom": sum(bool(ev.domain and ev.domain.search(str(r.get("domain") or ""))) for r in rs),
                "sponsor": sum(r["sponsor"] for r in rs), "miss": miss}

    fams = sorted({r["role_family"] for r in rows}, key=lambda f: -block([r for r in rows if r["role_family"] == f])["median"])
    all_b = block(rows)
    out = ["# Upskill priority", "",
           "Generated by `python tools/evidence_scan.py market` from the harvested postings. Rebuild it after the inventory or the harvest changes.", "",
           f"Scope: {len(rows)} postings after removing manager, principal, intern, analyst and QA titles"
           + (f", roles over {ev.years_total + 1} years" if ev.years_total else "")
           + (", roles closed to the candidate's work authorization" if ev.excluded_auth else "") + " and contract roles.", "",
           "**How to read this.** Coverage is the share of a posting's must-have lines backed by evidence, by term matching. It isn't the fit "
           "score from `framework/fit-framework.md`. Confirmed counts only confirmed evidence; with provisional adds the skills that have "
           "little behind them. An \"or\" line counts as met with any one of its terms. Bridges (same shape, different tech) count as not met.", "",
           f"{unread} must-have lines had no recognised term (often degree, communication or domain lines) and were left out.", "",
           "## Which roles are closest", "",
           "| Role family | Postings | Median coverage, confirmed | With provisional | Clear 60%, confirmed | Clear 60%, with provisional | Target domain | Known sponsors |",
           "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |"]
    for f in fams + ["All"]:
        b = all_b if f == "All" else block([r for r in rows if r["role_family"] == f])
        n = b["n"]
        out.append(f"| {f} | {n} | {b['median']:.0%} | {b['median_p']:.0%} | {b['gate']} ({b['gate'] / n:.0%}) | {b['gate_p']} ({b['gate_p'] / n:.0%}) "
                   f"| {b['dom'] / n:.0%} | {b['sponsor'] / n:.0%} |")

    def worth(t):
        return not (t in ev.family_of and ev.family_of[t]["earn"].startswith(("Not recommended", "Only for")))
    candidates = {t for t, n in tier.items() if n > 1 and worth(t)}
    out += ["", "## What to learn next, across all roles", "",
            "Each step picks the term that moves the most postings over 60% coverage, given the steps above it. It starts from confirmed evidence only, "
            "so a provisional skill appears here if making it real is worth it.", "",
            "| # | Learn | Status today | Postings it moves | Total over 60% | Family | Hours (estimate) | What earns it |", "| ---: | --- | --- | ---: | ---: | --- | ---: | --- |"]
    for k, (t, g, total) in enumerate(greedy(rows, conf, candidates, 15), 1):
        fam = ev.family_of.get(t)
        out.append(f"| {k} | {t} | {TIER_NAME[tier[t]]} | {g} | {total} ({total / len(rows):.0%}) | {fam['name'] if fam else ''} | "
                   f"{fam['hours'] if fam else ''} | {fam['earn'] if fam else ''} |")

    if ev.projects:
        gives = {p["name"]: {ev.canon(t) for t in p["gives"]} for p in ev.projects}
        known, left, passed = set(conf), dict(gives), sum(r["score"] >= .6 for r in rows)
        hours_of = {p["name"]: p for p in ev.projects}
        out += ["", "## Which build moves the most", "",
                "Terms come in bundles, so this is the real decision. Each row picks the build that moves the most postings per hour, given the rows "
                "above it and what each build depends on. Only finished work counts.", "",
                f"Today, on confirmed evidence alone: {passed} of {len(rows)} ({passed / len(rows):.0%}) clear 60%.", "",
                "| # | Build | Hours (estimate) | Postings it moves | Total over 60% | Why |", "| ---: | --- | ---: | ---: | ---: | --- |"]
        while left:
            def moved(name, rs=rows):
                return sum(coverage(r["lines"], known) < .6 <= coverage(r["lines"], known | left[name]) for r in rs)
            ready = [n for n in left if hours_of[n].get("needs", "") not in left] or list(left)
            name = max(ready, key=lambda n: moved(n) / hours_of[n]["hours"])
            n = moved(name)
            passed += n
            out.append(f"| {len(gives) - len(left) + 1} | {name} | {hours_of[name]['hours']} | {n} | {passed} ({passed / len(rows):.0%}) | "
                       f"{hours_of[name].get('note', '')} |")
            known |= left.pop(name)

    out += ["", "## By role family", ""]
    for f in fams:
        rs = [r for r in rows if r["role_family"] == f]
        b = block(rs)
        out += [f"### {f}", "", f"{b['n']} postings. Most common items without confirmed evidence: "
                + ", ".join(f"{t} ({n / b['n']:.0%}, {TIER_NAME[tier[t]]})" for t, n in b["miss"].most_common(14)) + ".", ""]
        steps = greedy(rs, conf, candidates, 5)
        if steps:
            out += ["Best next steps: " + "; ".join(f"{t} (+{g})" for t, g, _ in steps) + ".", ""]

    if ev.families:
        out += ["## Technology families by demand", "",
                "| Family | Postings asking for any of it | On record | Hours (estimate) | Hours per 1% of postings |", "| --- | ---: | --- | ---: | ---: |"]
        fam_rows = sorted(((sum(bool(r["all"] & {ev.canon(t) for t in fam["asked"]}) for r in rows), fam) for fam in ev.families),
                          key=lambda x: -x[0])
        for n, fam in fam_rows:
            share = n / len(rows) * 100
            per = f"{fam['hours'] / share:.1f}" if share else ""
            out.append(f"| {fam['name']} | {n} ({share:.0f}%) | {', '.join(fam['have']) or 'nothing'} | {fam['hours']} | {per} |")
    PRIORITY_MD.parent.mkdir(parents=True, exist_ok=True)
    PRIORITY_MD.write_text("\n".join(out) + "\n", encoding="utf-8")
    print(PRIORITY_MD)
    if a.json:
        keep = ["key", "title", "company", "role_family", "score", "with_prov", "sponsor"]
        Path(a.json).write_text(json.dumps([{k: r.get(k) for k in keep} | {"missing": sorted(t for t in r["all"] if tier[t] > 1)}
                                            for r in rows], indent=1), encoding="utf-8")
    return 0


def cmd_matrix(a) -> int:
    ev = Evidence()
    posts = harvest_postings(ev)
    asked = Counter()
    for d in posts:
        text = " ".join(x for x in (d.get("must_have") or []) + (d.get("responsibilities") or []) if isinstance(x, str))
        asked.update(ev.competencies_in(text))
    n = max(len(posts), 1)
    out = ["# Story matrix", "", "Generated by `python tools/evidence_scan.py matrix`. For each competency an interviewer can ask about, every item "
           "that shows it, not a chosen best.", "",
           f"\"Asked in\" is the share of {len(posts)} harvested postings that mention the competency in requirements or duties. Someone else's "
           "scenarios are for practice and are never the candidate's until adopted as their own.", "",
           "| Competency | Asked in | Confirmed | Provisional | Practice only |", "| --- | ---: | --- | --- | --- |"]
    thin = []
    for c in sorted(ev.competencies, key=lambda x: -asked[x]):
        group = {"confirmed": [], "provisional": [], "practice": []}
        for it in ev.items:
            if c in it["shows"]:
                group["confirmed" if it["status"] == "confirmed" else "practice" if it["status"] == "practice" else "provisional"].append(it["id"])
        out.append(f"| {c} | {asked[c] / n:.0%} | {', '.join(group['confirmed']) or '**none**'} | {', '.join(group['provisional'])} | {', '.join(group['practice'])} |")
        if len(group["confirmed"]) < 2:
            thin.append(f"- **{c}** (asked in {asked[c] / n:.0%}): {len(group['confirmed'])} confirmed item(s).")
    out += ["", "## Thin competencies", "", "Fewer than two confirmed items. Recall another real example, or practise with a scenario.", ""] + (thin or ["None."])
    silent = [it for it in ev.items if not it["shows"]]
    out += ["", "## Items with no competency tagged", "", "Skills and domain knowledge. Listed so they stay in view.", ""] + [f"- {item_line(i)}" for i in silent]
    out += ["", "## All stories", ""]
    for it in ev.items:
        if it["kind"] in ("story", "practice"):
            out.append(f"- {item_line(it)}: {', '.join(it['shows'])}. {it['note']}")
    MATRIX_MD.parent.mkdir(parents=True, exist_ok=True)
    MATRIX_MD.write_text("\n".join(out) + "\n", encoding="utf-8")
    print(MATRIX_MD)
    return 0


def cmd_bridges(a) -> int:
    ev = Evidence()
    out = ["# Tech bridges", "", "Generated from `tech-bridges.toml` by `python tools/evidence_scan.py bridges`. Edit the TOML.", "",
           "Use these when a story fits a question but the stack differs, or when a posting names a tool not used yet. A bridge is something to say "
           "out loud or in a cover letter. It never changes which technology a bullet or a story says was used. Text in [brackets] is only true once "
           "that work is done, so leave that sentence out until then.", ""]
    for f in ev.families:
        out += [f"## {f['name']}", "", f"- **On record:** {', '.join(f['have']) or 'nothing yet'}", f"- **Postings ask for:** {', '.join(f['asked'])}",
                f"- **What carries over:** {f['same']}", f"- **What really differs:** {f['differs']}", f"- **Say:** \"{f['say']}\"",
                f"- **To earn it:** {f['earn']} (about {f['hours']} hours, an estimate)", ""]
    BRIDGES_MD.parent.mkdir(parents=True, exist_ok=True)
    BRIDGES_MD.write_text("\n".join(out), encoding="utf-8")
    print(BRIDGES_MD)
    return 0


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("check").set_defaults(fn=cmd_check)
    s = sub.add_parser("scan")
    s.add_argument("app", nargs="?")
    s.add_argument("--jd")
    s.add_argument("--harvest")
    s.set_defaults(fn=cmd_scan)
    q = sub.add_parser("ask")
    q.add_argument("question")
    q.set_defaults(fn=cmd_ask)
    sub.add_parser("matrix").set_defaults(fn=cmd_matrix)
    sub.add_parser("bridges").set_defaults(fn=cmd_bridges)
    m = sub.add_parser("market")
    m.add_argument("--json", help="also write per-posting scores to this file")
    m.set_defaults(fn=cmd_market)
    a = p.parse_args()
    return a.fn(a)


if __name__ == "__main__":
    sys.exit(main())
