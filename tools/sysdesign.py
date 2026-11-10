#!/usr/bin/env python3
"""System design coach: a test bank, design cases, spaced repetition and progress, on top of the interview feed.

The shipped bank is study/system-design/: cards.toml (questions with answer keys), cases.toml (timed design cases with
a rubric) and cheatsheet.html (the study page). A personal copy of cards.toml or cases.toml in
06-interview-prep/system-design/ wins over the shipped one (that is where `ev` and `mine` links to your own work go).
Every answer you give is logged in 06-interview-prep/system-design/log.toml. Topics, demand and your ratings come from
the interview feed (tools/question_feed.py), so there is one taxonomy and one set of ratings.

    python tools/sysdesign.py check                         ids, topics and sources resolve; coverage of in-scope topics
    python tools/sysdesign.py status                        progress by area: cards seen, solid, due; weakest topics
    python tools/sysdesign.py next [-n 10]                  what to work on next: feed demand x gap, your scores, due cards
    python tools/sysdesign.py quiz [--topic T] [--domain D] [--level L] [-n 5] [--seed N] [--key]
                                                            cards to ask: due first, then the weakest topics, one level at a time
    python tools/sysdesign.py card <id>                     one card with its answer key
    python tools/sysdesign.py log <id> <score> [note] [--mode quiz|mock|self]
                                                            record an answer (card 0-2, case 0-100); prints when it's due again
    python tools/sysdesign.py case [id] [--key]             list the cases, or print one (--key: the answer and follow-ups)
    python tools/sysdesign.py sheet <topic|domain|words>    a cheat sheet built from the cards, in markdown

Levels: recall (name it) -> why (explain it) -> apply (a scenario) -> defend (hold it under follow-ups). They line up
with the feed's ratings: 1 can name it, 2 can explain it, 3 can defend it. Nothing here makes anything claimable.
"""

import argparse
import json
import random
import re
import sys
import tomllib
from collections import defaultdict
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import question_feed as qf  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SHIPPED = ROOT / "study" / "system-design"
SD = ROOT / "06-interview-prep" / "system-design"
CARDS = SD / "cards.toml" if (SD / "cards.toml").exists() else SHIPPED / "cards.toml"
CASES = SD / "cases.toml" if (SD / "cases.toml").exists() else SHIPPED / "cases.toml"
LOG = SD / "log.toml"
LEVELS = ["recall", "why", "apply", "defend"]
LEVEL_RATING = {"recall": 1, "why": 2, "apply": 2, "defend": 3}
INTERVALS = [3, 7, 21, 60]   # days until the next review after 1, 2, 3, 4+ solid answers in a row
MODES = {"quiz", "mock", "self"}
# Where each area is taught on the study page (cheatsheet.html), so `next` can point at the right chapter.
CHAPTER = {"design": "8 Cases", "scale": "2 Traffic and caching", "db": "3 Data", "msg": "4 Messaging",
           "dist": "5 Consistency and resilience", "api": "6 APIs and auth", "sec": "6 APIs and auth",
           "ms": "7 Services and migration", "ops": "7 Services and migration", "spring": "3 Data", "ai": "8 Cases"}


# ---------------------------------------------------------------- loading

class Coach:
    def __init__(self):
        c = tomllib.loads(CARDS.read_text(encoding="utf-8"))
        self.cards = {x["id"]: x for x in c.get("card", [])}
        self.card_order = [x["id"] for x in c.get("card", [])]
        self.scope_domains = set(c.get("scope_domains", []))
        self.scope_extra = set(c.get("scope_extra", []))
        self.scope_skip = set(c.get("scope_skip", []))
        self.cases = {x["id"]: x for x in tomllib.loads(CASES.read_text(encoding="utf-8")).get("case", [])} if CASES.exists() else {}
        self.attempts = tomllib.loads(LOG.read_text(encoding="utf-8")).get("attempt", []) if LOG.exists() else []
        self.feed = qf.Feed()
        self._prio = None

    # ---- scope
    def in_scope(self, tid: str) -> bool:
        t = self.feed.topics.get(tid)
        if not t or tid in self.scope_skip:
            return False
        return t["d"] in self.scope_domains or tid in self.scope_extra

    def scope_topics(self) -> list[str]:
        return [t for t in self.feed.order if self.in_scope(t)]

    def topic_cards(self, tid: str) -> list[str]:
        return [cid for cid in self.card_order if tid in self.cards[cid]["tp"]]

    # ---- history
    def history(self, cid: str) -> list[dict]:
        return sorted((a for a in self.attempts if a["id"] == cid), key=lambda a: a["date"])

    def state(self, cid: str) -> dict:
        h = self.history(cid)
        if not h:
            return {"seen": False, "last": None, "streak": 0, "due": date.today(), "n": 0}
        streak = 0
        for a in h:
            streak = streak + 1 if int(a["score"]) == 2 else 0
        last = h[-1]
        s = int(last["score"])
        gap = 1 if s == 0 else 2 if s == 1 else INTERVALS[min(streak, len(INTERVALS)) - 1]
        return {"seen": True, "last": s, "streak": streak, "due": date.fromisoformat(last["date"]) + timedelta(days=gap), "n": len(h),
                "note": last.get("note", "")}

    def topic_score(self, tid: str) -> float | None:
        """Mean of the latest score of each attempted card on the topic (0 to 2), or None when nothing was asked."""
        lasts = [self.state(c)["last"] for c in self.topic_cards(tid) if self.state(c)["seen"]]
        return sum(lasts) / len(lasts) if lasts else None

    def suggest_rating(self, tid: str) -> int | None:
        solid = {lv: False for lv in LEVELS}
        tried = False
        for c in self.topic_cards(tid):
            st = self.state(c)
            if st["seen"]:
                tried = True
                if st["last"] == 2:
                    solid[self.cards[c]["lv"]] = True
        mocks = [int(a["score"]) for a in self.attempts if a["id"].startswith("CASE-") and tid in self.cases.get(a["id"], {}).get("tp", [])]
        if not tried:   # a mock alone can only raise a rating: a passed case shows you can explain the topic in a design
            return 2 if mocks and max(mocks) >= 75 else None
        if (solid["defend"] or (mocks and max(mocks) >= 75)) and (solid["why"] or solid["apply"]):
            return 3
        if solid["why"] or solid["apply"]:
            return 2
        if solid["recall"] or any(self.state(c)["last"] for c in self.topic_cards(tid) if self.state(c)["seen"]):
            return 1
        return 0

    def priority(self) -> dict:
        if self._prio is None:
            self._prio = {r["id"]: r for r in self.feed.ranked()}
        return self._prio

    def due_cards(self) -> list[str]:
        today = date.today()
        return [c for c in self.card_order if self.state(c)["seen"] and self.state(c)["due"] <= today]


def resolve(coach: Coach, key: str) -> list[str]:
    f = coach.feed
    if key in f.topics:
        return [key]
    if key in f.domains:
        return [t for t in f.order if f.topics[t]["d"] == key and coach.in_scope(t)]
    words = key.lower().split()
    return [t for t in coach.scope_topics() if all(w in (f.topics[t]["n"] + " " + " ".join(f.topics[t]["kw"])).lower() for w in words)]


def rating_word(r) -> str:
    return "unrated" if r is None else f"{r} ({qf.RATING_WORDS[r]})"


# ---------------------------------------------------------------- check

def cmd_check(a) -> int:
    co = Coach()
    problems, notes = [], []
    srcs = {s["id"] for s in co.feed.sources} | {"std", "notes"}
    inv = co.feed.inventory()
    seen = set()
    for c in tomllib.loads(CARDS.read_text(encoding="utf-8")).get("card", []):
        cid = c.get("id", "?")
        if not re.fullmatch(r"SD-\d{3}", cid):
            problems.append(f"{cid}: id must look like SD-###")
        if cid in seen:
            problems.append(f"{cid}: duplicate id")
        seen.add(cid)
        for k in ("tp", "lv", "q", "a", "src"):
            if not c.get(k):
                problems.append(f"{cid}: missing {k}")
        for t in c.get("tp", []):
            if t not in co.feed.topics:
                problems.append(f"{cid}: topic {t} not in topics.toml")
        if c.get("lv") not in LEVELS:
            problems.append(f"{cid}: level {c.get('lv')!r} not one of {LEVELS}")
        if c.get("src") not in srcs:
            problems.append(f"{cid}: src {c.get('src')!r} is not a feed source, 'notes' or 'std'")
        for e in c.get("ev", []):
            if e not in inv:
                problems.append(f"{cid}: ev {e} not in evidence-inventory.toml")
            elif inv[e]["status"] in ("practice", "planned"):
                problems.append(f"{cid}: ev {e} is a {inv[e]['status']} item, not your work")
    for cid, k in co.cases.items():
        if not re.fullmatch(r"CASE-\d{2}", cid):
            problems.append(f"{cid}: id must look like CASE-##")
        for f in ("title", "tp", "prompt", "design", "deep"):
            if not k.get(f):
                problems.append(f"{cid}: missing {f}")
        for t in k.get("tp", []):
            if t not in co.feed.topics:
                problems.append(f"{cid}: topic {t} not in topics.toml")
        if k.get("src") not in srcs:
            problems.append(f"{cid}: src {k.get('src')!r} is not a feed source, 'notes' or 'std'")
    for n, at in enumerate(co.attempts, 1):
        i = at.get("id", "?")
        if i not in co.cards and i not in co.cases:
            problems.append(f"log entry {n}: {i} is not a card or case")
        sc = at.get("score")
        if i.startswith("SD-") and sc not in (0, 1, 2):
            problems.append(f"log entry {n}: card score must be 0, 1 or 2")
        if i.startswith("CASE-") and not (isinstance(sc, int) and 0 <= sc <= 100):
            problems.append(f"log entry {n}: case score must be 0 to 100")
        try:
            date.fromisoformat(at.get("date", ""))
        except ValueError:
            problems.append(f"log entry {n}: bad date {at.get('date')!r}")
    dem = co.feed.demand()
    bare = [t for t in co.scope_topics() if t in dem and not co.topic_cards(t)]
    if bare:
        notes.append(f"{len(bare)} asked topics in scope have no card yet: {', '.join(bare)}")
    for p in problems:
        print("PROBLEM", p)
    for n in notes:
        print("note:", n)
    if problems:
        return 1
    covered = sum(1 for t in co.scope_topics() if co.topic_cards(t))
    print(f"OK: {len(co.cards)} cards, {len(co.cases)} cases, {len(co.attempts)} logged answers; "
          f"{covered} of {len(co.scope_topics())} in-scope topics have cards.")
    return 0


# ---------------------------------------------------------------- status and next

def cmd_status(a) -> int:
    co = Coach()
    f = co.feed
    by = defaultdict(lambda: {"topics": 0, "cards": 0, "seen": 0, "solid": 0, "due": 0, "rated": 0})
    today = date.today()
    for t in co.scope_topics():
        d = f.topics[t]["d"]
        by[d]["topics"] += 1
        by[d]["rated"] += f.rating(t) is not None
    for cid in co.card_order:
        doms = {f.topics[t]["d"] for t in co.cards[cid]["tp"] if co.in_scope(t)} or {f.topics[co.cards[cid]["tp"][0]]["d"]}
        st = co.state(cid)
        for d in doms:
            by[d]["cards"] += 1
            by[d]["seen"] += st["seen"]
            by[d]["solid"] += st["last"] == 2
            by[d]["due"] += st["seen"] and st["due"] <= today
    print("# System design progress\n")
    print("| Area | Topics (rated) | Cards | Asked | Solid | Due now |")
    print("| --- | --- | --- | --- | --- | --- |")
    for d in sorted(by, key=lambda d: -by[d]["cards"]):
        r = by[d]
        print(f"| {f.domains.get(d, d)} | {r['topics']} ({r['rated']}) | {r['cards']} | {r['seen']} | {r['solid']} | {r['due']} |")
    weak = [(t, co.topic_score(t)) for t in co.scope_topics() if co.topic_score(t) is not None]
    weak.sort(key=lambda x: x[1])
    if weak:
        print("\nWeakest topics you've been tested on (mean of latest card scores, 0 to 2):")
        for t, s in weak[:6]:
            print(f"  {s:.1f}  {t}  {f.topics[t]['n']}")
    mocks = [x for x in co.attempts if x["id"].startswith("CASE-")]
    if mocks:
        print("\nMocks:")
        for m in mocks[-5:]:
            print(f"  {m['date']}  {m['id']} {co.cases.get(m['id'], {}).get('title', '')}: {m['score']}/100  {m.get('note', '')}")
    print(f"\n{len(co.due_cards())} cards due today; {sum(1 for c in co.card_order if not co.state(c)['seen'])} never asked; "
          f"{len(co.attempts)} answers logged.")
    print("Next: python tools/sysdesign.py next   |   python tools/sysdesign.py quiz")
    return 0


def plan_for(co: Coach, tid: str) -> str:
    sc, r = co.topic_score(tid), co.feed.rating(tid)
    lv_next = next((lv for lv in LEVELS if any(co.cards[c]["lv"] == lv and co.state(c)["last"] != 2 for c in co.topic_cards(tid))), None)
    if not co.topic_cards(tid):
        return "no cards yet: learn it from the study page, then ask for a drill"
    if sc is None:
        ch = "1 The interview" if tid in ("dc-tradeoff", "dc-estimate") else CHAPTER.get(co.feed.topics[tid]["d"], "study page")
        return f"learn it (chapter {ch}), then quiz from {lv_next or 'recall'}"
    if lv_next:
        return f"quiz at the {lv_next} level"
    cases = [k for k, v in co.cases.items() if tid in v["tp"]]
    return f"defend it in a mock ({', '.join(cases[:2])})" if cases else "all cards solid: keep the reviews"


def cmd_next(a) -> int:
    co = Coach()
    prio = co.priority()
    rows = []
    for t in co.scope_topics():
        p = prio.get(t, {}).get("priority", 0.0)
        sc = co.topic_score(t)
        weak = 0 if sc is None else (2 - sc) / 2
        due = sum(1 for c in co.topic_cards(t) if co.state(c)["seen"] and co.state(c)["due"] <= date.today())
        if p == 0 and not due:
            continue
        rows.append((p * (1 + weak) + due, t, p, sc, due))
    rows.sort(key=lambda r: (-r[0], r[1]))
    print("# System design: what to work on next (interview demand x your gap, raised by weak scores and due reviews)\n")
    for n, (s, t, p, sc, due) in enumerate(rows[: a.n], 1):
        tp = co.feed.topics[t]
        print(f"{n:>2}. {tp['n']}  [{t}]")
        print(f"    demand x gap {p:.1f} | rating {rating_word(co.feed.rating(t))} | "
              f"cards {sum(co.state(c)['seen'] for c in co.topic_cards(t))}/{len(co.topic_cards(t))} asked"
              f"{'' if sc is None else f' | score {sc:.1f}/2'}{f' | {due} due' if due else ''}")
        print(f"    -> {plan_for(co, t)}")
    print("\nStart: python tools/sysdesign.py quiz --topic <id>   (or no --topic for a mixed set)")
    return 0


# ---------------------------------------------------------------- quiz, card, log

def print_card(co: Coach, cid: str, key: bool, n: int | None = None) -> None:
    c = co.cards[cid]
    st = co.state(cid)
    head = f"{n}. " if n else ""
    seen = "new" if not st["seen"] else f"last {st['last']}/2, due {st['due'].isoformat()}"
    print(f"{head}[{cid}] {c['q']}")
    print(f"    {c['lv']} · {', '.join(c['tp'])} · {seen}")
    if key:
        for p in c["a"]:
            print(f"      - {p}")
        if c.get("trap"):
            print(f"      trap: {c['trap']}")
        if c.get("ev"):
            print(f"      your work to bring in (check first: approach_graph.py show {' '.join(c['ev'])}): {', '.join(c['ev'])}")
        if st["seen"] and st.get("note"):
            print(f"      last time: {st['note']}")


def cmd_card(a) -> int:
    co = Coach()
    if a.id not in co.cards:
        print(f"Unknown card {a.id}")
        return 1
    print_card(co, a.id, True)
    return 0


def cmd_quiz(a) -> int:
    co = Coach()
    rng = random.Random(a.seed)
    topics = None
    if a.topic:
        topics = set(resolve(co, a.topic))
        if not topics:
            print(f"No in-scope topic matches {a.topic!r}.")
            return 1
    if a.domain:
        dom = {t for t in co.scope_topics() if co.feed.topics[t]["d"] == a.domain}
        topics = dom if topics is None else topics & dom
    pool = [c for c in co.card_order if (topics is None or set(co.cards[c]["tp"]) & topics) and (not a.level or co.cards[c]["lv"] == a.level)]
    if not pool:
        print("No cards match.")
        return 1
    prio = co.priority()
    today = date.today()
    due = sorted((c for c in pool if co.state(c)["seen"] and co.state(c)["due"] <= today), key=lambda c: co.state(c)["due"])
    fresh = [c for c in pool if not co.state(c)["seen"]]

    def weight(c: str) -> float:
        tps = co.cards[c]["tp"]
        p = max(prio.get(t, {}).get("priority", 0.0) for t in tps) + 0.5
        sc = [co.topic_score(t) for t in tps if co.topic_score(t) is not None]
        weak = 1 + ((2 - min(sc)) / 2 if sc else 0.5)
        lv = LEVELS.index(co.cards[c]["lv"])
        # one level at a time: a topic's lower levels come before its higher ones
        lower_open = any(co.cards[o]["lv"] in LEVELS[:lv] and co.state(o)["last"] != 2 for t in tps for o in co.topic_cards(t))
        return p * weak * (0.25 if lower_open and not a.level else 1) + rng.random() * 0.3

    fresh.sort(key=weight, reverse=True)
    picked, per_topic = [], defaultdict(int)
    for c in due + fresh:
        if len(picked) >= a.n:
            break
        main = co.cards[c]["tp"][0]
        if not a.topic and per_topic[main] >= 2:
            continue
        picked.append(c)
        per_topic[main] += 1
    print(f"# System design quiz: {len(picked)} cards ({sum(c in due for c in picked)} due for review)\n")
    for n, c in enumerate(picked, 1):
        print_card(co, c, a.key, n)
        print()
    print("Grade each: 2 = the core points unprompted, 1 = partly or with hints, 0 = missed.")
    print("Record: python tools/sysdesign.py log <card> <0|1|2> \"what was missing\"")
    return 0


def toml_str(s: str) -> str:
    return json.dumps(s, ensure_ascii=False)


def cmd_log(a) -> int:
    co = Coach()
    i = a.id
    if i not in co.cards and i not in co.cases:
        print(f"Unknown card or case {i}")
        return 1
    if i in co.cards and a.score not in (0, 1, 2):
        print("A card score is 0, 1 or 2.")
        return 1
    if i in co.cases and not 0 <= a.score <= 100:
        print("A case score is 0 to 100.")
        return 1
    mode = a.mode or ("mock" if i in co.cases else "quiz")
    note = " ".join(a.note)
    block = f"\n[[attempt]]\nid = {toml_str(i)}\ndate = {toml_str(date.today().isoformat())}\nscore = {int(a.score)}\nmode = {toml_str(mode)}\nnote = {toml_str(note)}\n"
    LOG.parent.mkdir(parents=True, exist_ok=True)
    with LOG.open("a", encoding="utf-8", newline="\n") as fh:
        fh.write(block)
    co = Coach()
    tps = co.cards[i]["tp"] if i in co.cards else co.cases[i]["tp"]
    if i in co.cards:
        st = co.state(i)
        print(f"{i}: {a.score}/2 logged. Next review {st['due'].isoformat()} ({'streak ' + str(st['streak']) if st['streak'] else 'not solid yet'}).")
    else:
        print(f"{i}: {a.score}/100 logged ({'pass' if a.score >= 70 else 'below the 70 pass mark'}).")
    for t in tps:
        if not co.in_scope(t) and t not in co.feed.topics:
            continue
        sug, cur = co.suggest_rating(t), co.feed.rating(t)
        if sug is not None and sug != cur:
            print(f"  {t}: rating {rating_word(cur)} -> suggested {sug}. Tell the user, then: python tools/question_feed.py rate {t} {sug} \"<what they showed>\"")
    return 0


# ---------------------------------------------------------------- cases and sheets

def cmd_case(a) -> int:
    co = Coach()
    if not a.id:
        print("# System design cases\n")
        for cid, k in co.cases.items():
            last = [x for x in co.attempts if x["id"] == cid]
            tail = f"  (last mock {last[-1]['score']}/100)" if last else ""
            print(f"{cid}  [{k.get('kind', '')}] {k['title']}{tail}")
        print("\nPrint one: python tools/sysdesign.py case CASE-02   (add --key for the answer and follow-ups)")
        return 0
    if a.id not in co.cases:
        print(f"Unknown case {a.id}")
        return 1
    k = co.cases[a.id]
    print(f"# {a.id} {k['title']}  ({k.get('kind', '')}; topics: {', '.join(k['tp'])})\n")
    print(f"Prompt: {k['prompt']}\n")
    print("45 minutes: clarify 5, estimate 5, API and data 10, high-level 10, deep dive 10 to 15, wrap-up 5.")
    if not a.key:
        print("\nWork it on paper first; then rerun with --key.")
        return 0
    for field, title in (("clarify", "Clarify"), ("numbers", "Numbers"), ("api", "API"), ("data", "Data"), ("design", "Design"),
                         ("deep", "Deep dives the interviewer pushes"), ("fail", "Failure drills")):
        if k.get(field):
            print(f"\n## {title}")
            for x in k[field]:
                print(f"- {x}")
    if k.get("mine"):
        print(f"\n## Your own work\n{k['mine']}")
    print("\nRubric (100, pass 70): requirements 15, estimates 10, API and data 15, high-level 20, deep dive 20, trade-offs and failures 15, communication 5.")
    print(f"Log it: python tools/sysdesign.py log {a.id} <0-100> \"what cost points\"")
    return 0


def cmd_sheet(a) -> int:
    co = Coach()
    key = " ".join(a.what)
    tids = resolve(co, key)
    if not tids:
        print(f"Nothing in scope matches {key!r}. Try a topic id (scale-cache), a domain (dist) or words (circuit breaker).")
        return 1
    inv = co.feed.inventory()
    print(f"# Cheat sheet: {key}\n")
    for t in tids:
        tp = co.feed.topics[t]
        cards = co.topic_cards(t)
        if not cards:
            continue
        print(f"## {tp['n']}  `{t}`\n")
        for c in sorted(cards, key=lambda c: LEVELS.index(co.cards[c]["lv"])):
            cd = co.cards[c]
            print(f"**{cd['q']}** _({cd['lv']}, {c})_")
            for p in cd["a"]:
                print(f"- {p}")
            if cd.get("trap"):
                print(f"- Trap: {cd['trap']}")
            print()
        own = co.feed.own()[t]["items"]
        if own:
            print("Your work to draw on (candidates; read the knowledge base first): " +
                  ", ".join(f"{i} [{lb}]" for i, lb in own if i in inv))
        if tp.get("note"):
            print(f"Careful: {tp['note']}")
        cases = [k for k, v in co.cases.items() if t in v["tp"]]
        if cases:
            print(f"Cases: {', '.join(cases)}")
        print()
    return 0


# ---------------------------------------------------------------- main

def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("check").set_defaults(fn=cmd_check)
    sub.add_parser("status").set_defaults(fn=cmd_status)
    n = sub.add_parser("next")
    n.add_argument("-n", type=int, default=10)
    n.set_defaults(fn=cmd_next)
    q = sub.add_parser("quiz")
    q.add_argument("--topic")
    q.add_argument("--domain")
    q.add_argument("--level", choices=LEVELS)
    q.add_argument("-n", type=int, default=5)
    q.add_argument("--seed", type=int)
    q.add_argument("--key", action="store_true", help="print the answer keys (for the coach, or after you've answered)")
    q.set_defaults(fn=cmd_quiz)
    c = sub.add_parser("card")
    c.add_argument("id")
    c.set_defaults(fn=cmd_card)
    lg = sub.add_parser("log")
    lg.add_argument("id")
    lg.add_argument("score", type=int)
    lg.add_argument("note", nargs="*")
    lg.add_argument("--mode", choices=sorted(MODES))
    lg.set_defaults(fn=cmd_log)
    cs = sub.add_parser("case")
    cs.add_argument("id", nargs="?")
    cs.add_argument("--key", action="store_true")
    cs.set_defaults(fn=cmd_case)
    sh = sub.add_parser("sheet")
    sh.add_argument("what", nargs="+")
    sh.set_defaults(fn=cmd_sheet)
    a = p.parse_args()
    return a.fn(a)


if __name__ == "__main__":
    sys.exit(main())
