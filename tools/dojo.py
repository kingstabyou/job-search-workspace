#!/usr/bin/env python3
"""Active Interview Dojo — SM-2 Spaced Repetition, Timed SD Cases, 152 Practice Qs & Sev-1 War Rooms.

Stores personal review history, 0-3 topic ratings, timed SD mock logs, and real-interview
questions (weight=3) inside git-ignored `09-dashboard/workspace.db` (auto-initialized).

Usage:
  python tools/dojo.py seed                                           Seed general Staff-level SM-2 cards
  python tools/dojo.py import-sd                                      Import study/system-design/cards.toml into SM-2
  python tools/dojo.py status                                         Mastery heatmap across banks & pillars
  python tools/dojo.py quiz [--pillar k8s] [--count 3] [--show-answers]
  python tools/dojo.py log --card K8S-01 --score 4 [--notes "..."]    Log SM-2 confidence 1-5
  python tools/dojo.py case [list|CASE-01] [--show-answers|--case-score 82]
  python tools/dojo.py practice [--topic spring-config] [--level 3] [--count 5] [--show-answers]
  python tools/dojo.py war-room [--id 1..5]                           Launch Sev-1 Production Incident War Room
  python tools/dojo.py rate <topic_id> --rating 0..3 [--notes "..."]  Rate topic mastery (0-3)
  python tools/dojo.py record-interview --company "..." --round tech --question "..." [--topics "a,b"]
  python tools/dojo.py snapshot                                       Export 09-dashboard/state-snapshot.json
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import re
import sqlite3
import sys
import tomllib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DB = ROOT / "09-dashboard" / "workspace.db"

SD_RUBRIC_100 = [
    ("Requirements & Scope", 15),
    ("Back-of-Envelope Estimates", 10),
    ("API & Data Model", 15),
    ("High-Level Architecture", 20),
    ("Deep Dive & Bottlenecks", 20),
    ("Trade-offs & Failure Modes", 15),
    ("Communication & Time Management", 5),
]
SD_PASS_SCORE = 70
RATING_LABELS = {0: "untouched", 1: "can name it", 2: "can explain it", 3: "can defend it"}

SCHEMA = """
CREATE TABLE IF NOT EXISTS dojo_cards (
    card_id TEXT PRIMARY KEY,
    pillar TEXT NOT NULL,
    bank TEXT DEFAULT 'core',
    priority INTEGER DEFAULT 2,
    prompt TEXT NOT NULL,
    answer TEXT NOT NULL,
    trap TEXT DEFAULT '',
    easiness REAL DEFAULT 2.5,
    interval_days INTEGER DEFAULT 0,
    repetitions INTEGER DEFAULT 0,
    next_review_date TEXT NOT NULL,
    last_score INTEGER,
    reviews_count INTEGER DEFAULT 0,
    last_reviewed_at TEXT
);
CREATE TABLE IF NOT EXISTS drill_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    logged_at TEXT NOT NULL,
    mode TEXT NOT NULL,
    card_id TEXT,
    pillar TEXT,
    score INTEGER,
    notes TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS topic_ratings (
    topic_id TEXT PRIMARY KEY,
    rating INTEGER DEFAULT 0,
    ease REAL DEFAULT 2.5,
    interval_days INTEGER DEFAULT 1,
    next_due TEXT,
    last_practiced TEXT,
    note TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS sd_case_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    case_id TEXT NOT NULL,
    score INTEGER NOT NULL,
    passed INTEGER NOT NULL,
    notes TEXT DEFAULT '',
    logged_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS real_interviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company TEXT NOT NULL,
    role TEXT DEFAULT '',
    round TEXT DEFAULT 'tech',
    question_text TEXT NOT NULL,
    topic_ids TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    logged_at TEXT NOT NULL
);
"""

# General Staff-level active-recall cards (100% generic engineering fundamentals)
GENERAL_CORE_CARDS: list[dict] = [
    {
        "card_id": "K8S-01", "pillar": "k8s", "priority": 1,
        "prompt": "Why does putting a database connectivity check inside a Kubernetes livenessProbe cause cascading outages?",
        "answer": "If the database blips for 10 seconds, liveness fails on every pod simultaneously; kubelet restarts all pods at once, creating a cold-boot storm against the recovering DB. Keep dependency checks in readinessProbe (removes pod from Service endpoints without restarting) and reserve livenessProbe for local process liveness + startupProbe for slow warmup.",
        "trap": "Confusing readiness (traffic routing) with liveness (container restart).",
    },
    {
        "card_id": "K8S-02", "pillar": "k8s", "priority": 1,
        "prompt": "A JVM pod has -Xmx2g inside a 2Gi container memory limit and gets OOMKilled (Exit 137) at 65% heap. Why, and how do you fix it?",
        "answer": "Linux counts total container RSS: Heap + Metaspace + Direct ByteBuffers + Thread Stacks + CodeCache + native libs. Fix: Guaranteed QoS (requests == limits), -XX:MaxRAMPercentage=70.0, cap DirectMemorySize, and stream large payloads instead of loading full DOMs.",
        "trap": "Setting heap max equal to the container memory limit.",
    },
    {
        "card_id": "K8S-03", "pillar": "k8s", "priority": 2,
        "prompt": "How do you execute a zero-drop rolling deploy for stateful WebSocket/HTTP pods on Kubernetes?",
        "answer": "Set maxUnavailable=0, maxSurge=1, a PodDisruptionBudget, a preStop sleep (5-10s so kube-proxy Endpoints drain asynchronously), graceful application shutdown (30s), terminationGracePeriodSeconds >= 60, and jittered client reconnect.",
        "trap": "Assuming SIGTERM instantaneously stops new traffic before Endpoints propagation finishes.",
    },
    {
        "card_id": "KAFKA-01", "pillar": "kafka", "priority": 1,
        "prompt": "Does Kafka enable.idempotence=true give end-to-end exactly-once when a consumer writes to PostgreSQL? How do you actually achieve it?",
        "answer": "No. Kafka idempotence only deduplicates producer retries into a partition, and Kafka EOS only spans Kafka-to-Kafka streams. Across Kafka + an external DB, use At-Least-Once delivery + an Idempotent Consumer: insert event_id into a UNIQUE processed_events table in the same local DB transaction as the business write (paired with Transactional Outbox on the producer).",
        "trap": "Claiming Kafka EOS automatically guarantees exactly-once external DB writes.",
    },
    {
        "card_id": "KAFKA-02", "pillar": "kafka", "priority": 1,
        "prompt": "What broker and producer settings guarantee a committed event is never lost on broker failure?",
        "answer": "Topic: replication.factor=3, min.insync.replicas=2, unclean.leader.election.enable=false. Producer: acks=all, enable.idempotence=true, retries=MAX_INT, sensible delivery.timeout.ms.",
        "trap": "Setting acks=all while leaving min.insync.replicas=1.",
    },
    {
        "card_id": "KAFKA-03", "pillar": "kafka", "priority": 2,
        "prompt": "A consumer group enters an infinite rebalance loop with CommitFailedException. What caused it and how do you fix it?",
        "answer": "Processing a batch of max.poll.records exceeded max.poll.interval.ms, causing the broker to evict the member. Lower max.poll.records, use CooperativeStickyAssignor, fix slow N+1 lookups, and route non-retryable poison pills immediately to a Dead-Letter Topic (DLT).",
        "trap": "Adding more replicas than partitions (extra replicas sit idle).",
    },
    {
        "card_id": "REDIS-01", "pillar": "redis", "priority": 1,
        "prompt": "Explain cache stampede (thundering herd) on synchronized key expiration and three ways to prevent it.",
        "answer": "When many hot keys expire simultaneously, concurrent threads miss Redis and slam the primary DB with identical expensive queries. Mitigate with: (1) randomized TTL jitter, (2) singleflight / lease-lock coalescing or atomic pointer swap warmed asynchronously, and (3) stale-while-revalidate fallback.",
        "trap": "Using a bare naive TTL across shared catalog keys.",
    },
    {
        "card_id": "DB-01", "pillar": "db", "priority": 1,
        "prompt": "Why does calling an external HTTP API inside a @Transactional service method exhaust HikariCP under slow network conditions?",
        "answer": "The JDBC connection stays checked out for the full HTTP call duration instead of a few milliseconds of SQL. Under latency spikes, every request thread pins a DB connection until maxPoolSize hits 100% and new traffic times out. Move network calls outside transactions (Outbox + async worker) and enforce strict HTTP timeouts.",
        "trap": "Raising HikariCP maximumPoolSize to 200 instead of shortening transaction hold times.",
    },
    {
        "card_id": "AWS-01", "pillar": "cloud", "priority": 1,
        "prompt": "Why place PgBouncer or Amazon RDS Proxy in front of a relational DB when services already use HikariCP?",
        "answer": "HikariCP only pools inside one process. When autoscaling grows from 4 to 25 pods, 25 x poolSize exhausts DB max_connections. A shared proxy multiplexes connections across the fleet AND masks Multi-AZ failover disruption by preserving client TCP sessions.",
        "trap": "Assuming per-JVM connection pooling prevents cluster-wide connection storms.",
    },
    {
        "card_id": "DIST-01", "pillar": "dist", "priority": 1,
        "prompt": "How do you guarantee a checkout payment endpoint never double-charges a card under client retries and out-of-order webhooks?",
        "answer": "Require a client-generated Idempotency-Key persisted under a UNIQUE constraint, forward that exact key to the payment provider on retries, model payment state as a monotonic state machine accepting out-of-order webhook updates idempotently, and reconcile daily against provider settlement reports.",
        "trap": "Relying only on frontend button disabling or in-memory deduplication.",
    },
]


class _AutoCloseConn(sqlite3.Connection):
    def __exit__(self, exc_type, exc_val, exc_tb):
        try:
            return super().__exit__(exc_type, exc_val, exc_tb)
        finally:
            self.close()


def now_iso() -> str:
    return dt.datetime.now().astimezone().isoformat(timespec="seconds")


def connect(db_path: Path = DEFAULT_DB) -> sqlite3.Connection:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(db_path, factory=_AutoCloseConn)
    conn.row_factory = sqlite3.Row
    conn.executescript(SCHEMA)
    return conn


def sm2_update(easiness: float, interval: int, reps: int, score: int) -> tuple[float, int, int]:
    q = max(1, min(5, int(score)))
    ef = max(1.3, easiness + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)))
    if q < 3:
        return round(ef, 2), 1, 0
    new_reps = reps + 1
    new_int = 1 if new_reps == 1 else (4 if new_reps == 2 else max(1, round(interval * ef)))
    return round(ef, 2), new_int, new_reps


def seed_cards(db_path: Path = DEFAULT_DB) -> tuple[int, int]:
    today = dt.date.today().isoformat()
    inserted = 0
    with connect(db_path) as conn:
        for c in GENERAL_CORE_CARDS:
            cur = conn.execute(
                """INSERT OR IGNORE INTO dojo_cards
                   (card_id, pillar, bank, priority, prompt, answer, trap, next_review_date)
                   VALUES (?, ?, 'core', ?, ?, ?, ?, ?)""",
                (c["card_id"], c["pillar"], c["priority"], c["prompt"], c["answer"], c["trap"], today),
            )
            inserted += cur.rowcount
        total = conn.execute("SELECT COUNT(*) FROM dojo_cards").fetchone()[0]
    return inserted, total


def import_sd_cards(db_path: Path = DEFAULT_DB, root: Path = ROOT) -> dict:
    sd_path = root / "study" / "system-design" / "cards.toml"
    if not sd_path.exists():
        return {"inserted": 0, "total": 0}
    cards = tomllib.loads(sd_path.read_text(encoding="utf-8")).get("card", [])
    today = dt.date.today().isoformat()
    inserted = 0
    with connect(db_path) as conn:
        for c in cards:
            cid = c["id"].strip()
            tps = c.get("tp", [])
            pillar = f"sd-{tps[0].split('-')[0]}" if tps else "sd-design"
            prio = 1 if c.get("lv") in ("defend", "apply") else 2
            ans = " | ".join(c.get("a", []))
            trap = c.get("trap", "")
            cur = conn.execute(
                """INSERT OR IGNORE INTO dojo_cards
                   (card_id, pillar, bank, priority, prompt, answer, trap, next_review_date)
                   VALUES (?, ?, 'study-sd', ?, ?, ?, ?, ?)""",
                (cid, pillar, prio, c["q"], ans, trap, today),
            )
            inserted += cur.rowcount
        grand = conn.execute("SELECT COUNT(*) FROM dojo_cards").fetchone()[0]
    return {"inserted": inserted, "sd_source": len(cards), "grand_total": grand}


def dojo_status(db_path: Path = DEFAULT_DB) -> dict:
    today = dt.date.today().isoformat()
    with connect(db_path) as conn:
        rows = conn.execute("SELECT * FROM dojo_cards ORDER BY pillar, priority, card_id").fetchall()
        sessions = conn.execute("SELECT COUNT(*) FROM drill_sessions").fetchone()[0]
        rated = conn.execute("SELECT COUNT(*) FROM topic_ratings WHERE rating > 0").fetchone()[0]
        cases_logged = conn.execute("SELECT COUNT(*) FROM sd_case_logs").fetchone()[0]
    by_bank: dict[str, dict] = {}
    by_pillar: dict[str, dict] = {}
    due = mastered = 0
    for r in rows:
        b = r["bank"] or "core"
        p = r["pillar"]
        bk = by_bank.setdefault(b, {"total": 0, "due": 0, "mastered": 0})
        pl = by_pillar.setdefault(p, {"total": 0, "due": 0, "mastered": 0, "bank": b})
        bk["total"] += 1
        pl["total"] += 1
        if r["next_review_date"] <= today:
            due += 1
            bk["due"] += 1
            pl["due"] += 1
        if r["last_score"] is not None and r["last_score"] >= 4 and r["repetitions"] >= 1:
            mastered += 1
            bk["mastered"] += 1
            pl["mastered"] += 1
    return {
        "total": len(rows), "due": due, "mastered": mastered,
        "readiness_pct": round((mastered / max(len(rows), 1)) * 100.0, 1),
        "sessions_logged": sessions, "topics_rated": rated, "sd_cases_logged": cases_logged,
        "by_bank": by_bank, "by_pillar": by_pillar,
    }


def get_due_cards(pillar: str | None = None, bank: str | None = None, limit: int = 3, db_path: Path = DEFAULT_DB) -> list[dict]:
    today = dt.date.today().isoformat()
    where, params = [], []
    if pillar:
        where.append("LOWER(pillar)=LOWER(?)")
        params.append(pillar)
    if bank and bank != "all":
        where.append("LOWER(bank)=LOWER(?)")
        params.append(bank)
    sql = "SELECT * FROM dojo_cards" + (" WHERE " + " AND ".join(where) if where else "")
    sql += " ORDER BY (next_review_date <= ?) DESC, priority ASC, COALESCE(last_score, 0) ASC, next_review_date ASC LIMIT ?"
    params.extend([today, limit])
    with connect(db_path) as conn:
        return [dict(r) for r in conn.execute(sql, params).fetchall()]


def log_review(card_id: str, score: int, notes: str = "", db_path: Path = DEFAULT_DB) -> dict:
    with connect(db_path) as conn:
        row = conn.execute("SELECT * FROM dojo_cards WHERE UPPER(card_id)=UPPER(?)", (card_id,)).fetchone()
        if not row:
            raise KeyError(f"Card '{card_id}' not found. Run `python tools/dojo.py seed` first.")
        ef, interval, reps = sm2_update(row["easiness"], row["interval_days"], row["repetitions"], score)
        nxt = (dt.date.today() + dt.timedelta(days=interval)).isoformat()
        ts = now_iso()
        conn.execute(
            "UPDATE dojo_cards SET easiness=?, interval_days=?, repetitions=?, next_review_date=?, last_score=?, reviews_count=reviews_count+1, last_reviewed_at=? WHERE card_id=?",
            (ef, interval, reps, nxt, score, ts, row["card_id"]),
        )
        conn.execute(
            "INSERT INTO drill_sessions(logged_at, mode, card_id, pillar, score, notes) VALUES (?, 'sm2-card', ?, ?, ?, ?)",
            (ts, row["card_id"], row["pillar"], score, notes),
        )
    return {"card_id": row["card_id"], "score": score, "easiness": ef, "interval_days": interval, "next_review_date": nxt}


def load_sd_cases(root: Path = ROOT) -> list[dict]:
    p = root / "study" / "system-design" / "cases.toml"
    return tomllib.loads(p.read_text(encoding="utf-8")).get("case", []) if p.exists() else []


def rate_topic(topic_id: str, rating: int, note: str = "", preserve_higher: bool = False, db_path: Path = DEFAULT_DB) -> dict:
    r = max(0, min(3, int(rating)))
    today = dt.date.today()
    intervals = {0: 1, 1: 3, 2: 10, 3: 21}
    with connect(db_path) as conn:
        ex = conn.execute("SELECT rating, ease FROM topic_ratings WHERE topic_id=?", (topic_id,)).fetchone()
        if ex and preserve_higher and ex["rating"] > r:
            r = ex["rating"]
        ease = float(ex["ease"]) if ex else 2.5
        interval = intervals[r]
        nxt = (today + dt.timedelta(days=interval)).isoformat()
        conn.execute(
            """INSERT INTO topic_ratings(topic_id, rating, ease, interval_days, next_due, last_practiced, note)
               VALUES (?, ?, ?, ?, ?, ?, ?)
               ON CONFLICT(topic_id) DO UPDATE SET
                 rating=excluded.rating, interval_days=excluded.interval_days, next_due=excluded.next_due,
                 last_practiced=excluded.last_practiced, note=CASE WHEN excluded.note != '' THEN excluded.note ELSE topic_ratings.note END""",
            (topic_id, r, ease, interval, nxt, today.isoformat(), note),
        )
    return {"topic_id": topic_id, "rating": r, "label": RATING_LABELS[r], "next_due": nxt, "interval_days": interval}


def log_sd_case(case_id: str, score: int, notes: str = "", db_path: Path = DEFAULT_DB, root: Path = ROOT) -> dict:
    cases = {c["id"].upper(): c for c in load_sd_cases(root)}
    cid = case_id.strip().upper()
    if cid not in cases:
        raise KeyError(f"SD Case '{case_id}' not found.")
    case = cases[cid]
    sc = max(0, min(100, int(score)))
    passed = 1 if sc >= SD_PASS_SCORE else 0
    ts = now_iso()
    with connect(db_path) as conn:
        conn.execute("INSERT INTO sd_case_logs(case_id, score, passed, notes, logged_at) VALUES (?, ?, ?, ?, ?)", (cid, sc, passed, notes, ts))
        conn.execute("INSERT INTO drill_sessions(logged_at, mode, card_id, pillar, score, notes) VALUES (?, 'sd-case', ?, 'sd-design', ?, ?)", (ts, cid, max(1, min(5, round(sc / 20))), notes))
    mapped = 3 if sc >= 85 else (2 if sc >= 70 else (1 if sc >= 45 else 0))
    for tp in case.get("tp", []):
        rate_topic(tp, mapped, note=f"From {cid} ({sc}/100)", preserve_higher=True, db_path=db_path)
    return {"case_id": cid, "title": case["title"], "score": sc, "passed": bool(passed), "updated_topics": case.get("tp", [])}


def load_practice_questions(root: Path = ROOT) -> list[dict]:
    p = root / "study" / "interview-feed" / "practice.toml"
    if not p.exists():
        return []
    out: list[dict] = []
    for st in tomllib.loads(p.read_text(encoding="utf-8")).get("set", []):
        for idx, q in enumerate(st.get("q", []), 1):
            out.append({
                "id": f"{st.get('id', 'P')}-{idx:02d}",
                "set_title": st.get("title", ""),
                "lvl": int(q.get("lvl", 2)),
                "form": q.get("f", "concept"),
                "topics": list(q.get("tp", [])),
                "question": q.get("t", ""),
                "key": q.get("key", ""),
                "practice_only": True,
            })
    return out


def get_war_room(num: int = 1, root: Path = ROOT) -> str:
    p = root / "study" / "war-rooms" / "sev1-scenarios.md"
    if not p.exists():
        return "study/war-rooms/sev1-scenarios.md not found."
    sections = re.split(r"(?m)^## War Room ", p.read_text(encoding="utf-8"))[1:]
    if not sections:
        return ""
    idx = max(0, min(len(sections) - 1, num - 1))
    return "## War Room " + sections[idx].strip()


def record_real_interview(company: str, round_name: str, question: str, topics: list[str] | None = None, role: str = "", notes: str = "", db_path: Path = DEFAULT_DB) -> dict:
    ts = now_iso()
    tids = [t.strip() for t in (topics or []) if t.strip()]
    with connect(db_path) as conn:
        conn.execute(
            "INSERT INTO real_interviews(company, role, round, question_text, topic_ids, notes, logged_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (company, role, round_name, question, ", ".join(tids), notes, ts),
        )
    return {"company": company, "round": round_name, "topic_ids": tids, "logged_at": ts}


def export_snapshot(db_path: Path = DEFAULT_DB, out_path: Path | None = None) -> Path:
    target = out_path or (db_path.parent / "state-snapshot.json")
    with connect(db_path) as conn:
        snap = {
            "exported_at": now_iso(),
            "dojo_reviews": [dict(r) for r in conn.execute("SELECT card_id, pillar, bank, easiness, interval_days, repetitions, next_review_date, last_score, reviews_count FROM dojo_cards WHERE reviews_count > 0 ORDER BY card_id").fetchall()],
            "topic_ratings": [dict(r) for r in conn.execute("SELECT * FROM topic_ratings WHERE rating > 0 ORDER BY topic_id").fetchall()],
            "sd_case_logs": [dict(r) for r in conn.execute("SELECT * FROM sd_case_logs ORDER BY id DESC LIMIT 50").fetchall()],
            "real_interviews": [dict(r) for r in conn.execute("SELECT * FROM real_interviews ORDER BY id DESC LIMIT 50").fetchall()],
        }
    target.write_text(json.dumps(snap, indent=2), encoding="utf-8")
    return target


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Active Interview Dojo (SM-2, SD Cases, 152 Practice Qs, War Rooms)")
    ap.add_argument("--db", type=Path, default=DEFAULT_DB)
    ap.add_argument("--json", action="store_true")
    sub = ap.add_subparsers(dest="cmd", required=True)

    sub.add_parser("seed")
    sub.add_parser("import-sd")
    sub.add_parser("status")
    sub.add_parser("snapshot")

    p_q = sub.add_parser("quiz")
    p_q.add_argument("--pillar")
    p_q.add_argument("--bank", default="all")
    p_q.add_argument("--count", type=int, default=3)
    p_q.add_argument("--show-answers", action="store_true")

    p_l = sub.add_parser("log")
    p_l.add_argument("--card", required=True)
    p_l.add_argument("--score", type=int, required=True, choices=[1, 2, 3, 4, 5])
    p_l.add_argument("--notes", default="")

    p_c = sub.add_parser("case")
    p_c.add_argument("target", nargs="?", default="list")
    p_c.add_argument("--show-answers", action="store_true")
    p_c.add_argument("--case-score", type=int)
    p_c.add_argument("--notes", default="")

    p_p = sub.add_parser("practice")
    p_p.add_argument("--topic")
    p_p.add_argument("--level", type=int, choices=[1, 2, 3])
    p_p.add_argument("--count", type=int, default=5)
    p_p.add_argument("--show-answers", action="store_true")

    p_w = sub.add_parser("war-room")
    p_w.add_argument("--id", type=int, default=1)

    p_r = sub.add_parser("rate")
    p_r.add_argument("topic_id")
    p_r.add_argument("--rating", type=int, required=True, choices=[0, 1, 2, 3])
    p_r.add_argument("--notes", default="")

    p_ri = sub.add_parser("record-interview")
    p_ri.add_argument("--company", required=True)
    p_ri.add_argument("--role", default="")
    p_ri.add_argument("--round", default="tech")
    p_ri.add_argument("--question", required=True)
    p_ri.add_argument("--topics", default="")
    p_ri.add_argument("--notes", default="")

    args = ap.parse_args(argv)
    if args.cmd == "seed":
        ins, tot = seed_cards(args.db)
        print(json.dumps({"inserted": ins, "total": tot}, indent=2))
    elif args.cmd == "import-sd":
        print(json.dumps(import_sd_cards(args.db), indent=2))
    elif args.cmd == "status":
        print(json.dumps(dojo_status(args.db), indent=2))
    elif args.cmd == "snapshot":
        p = export_snapshot(args.db)
        print(json.dumps({"snapshot": str(p)}, indent=2))
    elif args.cmd == "quiz":
        cards = get_due_cards(args.pillar, args.bank, args.count, args.db)
        if args.json:
            print(json.dumps(cards, indent=2))
        else:
            for i, c in enumerate(cards, 1):
                print(f"\n[{i}] {c['card_id']} ({c['pillar']} | {c['bank']})\n  Q: {c['prompt']}")
                if args.show_answers:
                    print(f"  A: {c['answer']}\n  Trap: {c['trap']}")
    elif args.cmd == "log":
        print(json.dumps(log_review(args.card, args.score, args.notes, args.db), indent=2))
    elif args.cmd == "case":
        if args.target.lower() == "list":
            for c in load_sd_cases():
                print(f"  - {c['id']:<8} [{c.get('kind','classic'):<7}] {c['title']}")
        elif args.case_score is not None:
            print(json.dumps(log_sd_case(args.target, args.case_score, args.notes, args.db), indent=2))
        else:
            cases = {c["id"].upper(): c for c in load_sd_cases()}
            c = cases.get(args.target.upper())
            if not c:
                sys.exit(f"Case '{args.target}' not found.")
            print(f"=== {c['id']} — {c['title']} (45 min · 100 pts · pass {SD_PASS_SCORE}) ===\nPROMPT: {c['prompt']}")
            if args.show_answers:
                for k in ("clarify", "numbers", "api", "data", "design", "deep", "fail"):
                    if c.get(k):
                        print(f"\n[{k.upper()}]\n" + "\n".join(f"  - {x}" for x in c[k]))
    elif args.cmd == "practice":
        qs = load_practice_questions()
        if args.topic:
            tl = args.topic.lower()
            qs = [q for q in qs if any(tl in tp.lower() for tp in q["topics"]) or tl in q["set_title"].lower()]
        if args.level:
            qs = [q for q in qs if q["lvl"] == args.level]
        qs = sorted(qs, key=lambda x: (-x["lvl"], x["id"]))[: args.count]
        if args.json:
            print(json.dumps(qs, indent=2))
        else:
            for i, q in enumerate(qs, 1):
                print(f"\n[{i}] {q['id']} (Lvl {q['lvl']} | {', '.join(q['topics'])})\n  Q: {q['question']}")
                if args.show_answers:
                    print(f"  Key: {q['key']}")
    elif args.cmd == "war-room":
        print(get_war_room(args.id))
    elif args.cmd == "rate":
        print(json.dumps(rate_topic(args.topic_id, args.rating, args.notes, db_path=args.db), indent=2))
    elif args.cmd == "record-interview":
        tids = [x.strip() for x in args.topics.split(",") if x.strip()]
        print(json.dumps(record_real_interview(args.company, args.round, args.question, tids, args.role, args.notes, args.db), indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
