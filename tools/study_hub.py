#!/usr/bin/env python3
"""Offline Study Hub Planner (`tools/study_hub.py`).

Maps any job description (`--app`, `--text`) to the 12 shipped offline lesson decks
(`study/lessons/*/index.html`), 109 System Design cards, 152 practice Qs, 5 generic Sev-1
War Rooms, and user-authored `04-playbooks/` — explicitly surfacing `"Not covered"` JD
technologies so no posting falsely appears 100% covered.

Usage:
  python tools/study_hub.py --text "Java, Spring Boot, Kafka, Kubernetes, Rust"
  python tools/study_hub.py --app <company>_<role>
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import re
import sys
import tomllib
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import lesson_deck  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent

DECK_KEYWORDS: dict[str, list[str]] = {
    "java-core": ["java", "jvm", "concurrency", "multithread", "gc", "thread"],
    "spring": ["spring", "spring boot", "jpa", "hibernate", "aop", "jdbc"],
    "sql": ["sql", "postgres", "postgresql", "oracle", "mysql", "database", "index", "acid", "transaction"],
    "scaling": ["scalability", "cache", "redis", "kafka", "sharding", "load balancer", "distributed", "high throughput", "cdn"],
    "cloud": ["aws", "azure", "gcp", "kubernetes", "k8s", "docker", "terraform", "ci/cd", "observability", "devops", "sre"],
    "api-security": ["rest", "api", "oauth", "jwt", "security", "http", "grpc", "graphql", "auth"],
    "ai-engineering": ["ai", "llm", "rag", "agent", "agentic", "mcp", "genai", "prompt", "eval"],
    "coding": ["algorithm", "data structure", "leetcode", "coding", "graph", "dynamic programming"],
    "low-level-design": ["low-level design", "lld", "object-oriented", "design pattern", "solid"],
    "react-typescript": ["react", "typescript", "javascript", "frontend", "front-end", "full-stack", "next.js"],
    "behavioural": ["leadership", "conflict", "behavioural", "behavioral", "cross-functional", "stakeholder"],
    "lab-tutorial": ["spring", "concurrency", "threads", "java", "lab"],
}

TECH_PROBE_RX = re.compile(
    r"\b(Scala|Elixir|Ruby|Rails|PHP|Laravel|C\+\+|C#|\.NET|Swift|Kotlin|Rust|"
    r"Spark|Flink|Airflow|Snowflake|Databricks|BigQuery|Redshift|dbt|Hadoop|Cassandra|"
    r"DynamoDB|MongoDB|Neo4j|RabbitMQ|Pulsar|Istio|Envoy|ArgoCD|Ansible|Pulumi|"
    r"Salesforce|SAP|ServiceNow|Workday|MuleSoft|COBOL|Solidity|PyTorch|TensorFlow|Angular|Vue|Go|Golang)\b",
    re.I,
)


def _word_hit(low: str, kw: str) -> bool:
    if len(kw) <= 3:
        return bool(re.search(rf"(?<![a-z0-9]){re.escape(kw)}(?![a-z0-9])", low))
    return kw in low


def build_plan(jd_text: str, label: str = "study-plan", root: Path = ROOT) -> dict:
    low = (jd_text or "").lower()
    matched_decks: list[dict] = []
    matched_terms: set[str] = set()

    for name in lesson_deck.decks():
        kws = DECK_KEYWORDS.get(name, [])
        hits = [k for k in kws if _word_hit(low, k)]
        always_include = name in ("behavioural", "coding")
        if hits or always_include:
            matched_terms.update(hits)
            deck_dir = root / "study" / "lessons" / name
            matched_decks.append({
                "name": name,
                "hits": hits or ["always-on senior loop"],
                "score": len(hits) * 2 + (0 if always_include and not hits else 1),
                "index_rel": f"study/lessons/{name}/index.html" if (deck_dir / "index.html").exists() else f"study/lessons/{name}/deck.js",
            })
    matched_decks.sort(key=lambda x: (-x["score"], x["name"]))

    # Match personal playbooks in 04-playbooks/
    playbooks: list[dict] = []
    for sub in ("retro-arch", "scenarios"):
        d = root / "04-playbooks" / sub
        if d.exists():
            for md in sorted(d.glob("*.md")):
                toks = [t for t in md.stem.lower().split("-") if len(t) >= 3]
                hits = [t for t in toks if t in low]
                if hits:
                    matched_terms.update(hits)
                    playbooks.append({"kind": sub, "path": md.relative_to(root).as_posix(), "hits": hits})

    # Match System Design cases
    cases_p = root / "study" / "system-design" / "cases.toml"
    sd_cases: list[dict] = []
    if cases_p.exists():
        for c in tomllib.loads(cases_p.read_text(encoding="utf-8")).get("case", []):
            blob = f"{c.get('title', '')} {c.get('prompt', '')}".lower()
            ov = [w for w in ("rate", "booking", "chat", "payment", "notification", "feed", "ai", "assistant", "stream", "ride", "seat") if w in blob and w in low]
            if ov:
                sd_cases.append({"id": c["id"], "title": c["title"], "hits": ov})

    # Explicitly surface Not Covered JD technologies
    not_covered: list[str] = []
    seen_nc: set[str] = set()
    for m in TECH_PROBE_RX.finditer(jd_text or ""):
        tok = m.group(1)
        if tok.lower() not in matched_terms and tok.lower() not in seen_nc:
            seen_nc.add(tok.lower())
            not_covered.append(tok)

    return {
        "label": label,
        "generated_at": dt.date.today().isoformat(),
        "decks": matched_decks,
        "playbooks": playbooks,
        "sd_cases": sd_cases[:5],
        "not_covered": not_covered,
    }


def render_plan_md(plan: dict) -> str:
    lines = [
        f"# Offline Interview Study Plan: `{plan['label']}`",
        "",
        f"- **Generated:** {plan['generated_at']} (100% offline study assets)",
        "",
        "## 1. Recommended Offline Lesson Decks (`study/lessons/`)",
        "",
        "| Deck | Matched Signals | Local Offline File |",
        "| --- | --- | --- |",
    ]
    for d in plan["decks"]:
        lines.append(f"| **{d['name']}** | `{', '.join(d['hits'][:5])}` | `{d['index_rel']}` |")

    if plan["sd_cases"]:
        lines += ["", "## 2. Matching Timed 45-Min System Design Mocks (`tools/dojo.py case <ID>`)", ""]
        for c in plan["sd_cases"]:
            lines.append(f"- **`{c['id']}`:** {c['title']} *(matched: {', '.join(c['hits'])})*")

    if plan["playbooks"]:
        lines += ["", "## 3. Personal Retro-Arch Playbooks & Scenarios (`04-playbooks/`)", ""]
        for pb in plan["playbooks"]:
            lines.append(f"- **`{pb['kind']}`:** `{pb['path']}` *(matched: {', '.join(pb['hits'])})*")

    lines += [
        "",
        "## 4. Not Covered by Shipped Study Decks (Prepare Explicitly)",
        "",
    ]
    if plan["not_covered"]:
        lines.append("- **Unmatched JD Technologies:** " + ", ".join(f"`{t}`" for t in plan["not_covered"]))
        lines.append("- Use `retro-architect` to scaffold a playbook or `tools/question_feed.py` to log questions if targeting these roles.")
    else:
        lines.append("- No major uncovered stack tokens detected in the pasted text.")
    return "\n".join(lines) + "\n"


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Offline Study Hub Planner (12 Decks + SD Cases + Not Covered)")
    ap.add_argument("--app", help="Application slug under 03-applications/")
    ap.add_argument("--text", help="Free-text skills or job description")
    ap.add_argument("--out", type=Path)
    ap.add_argument("--json", action="store_true")
    args = ap.parse_args(argv)

    if args.app:
        app_dir = ROOT / "03-applications" / args.app
        p_file = app_dir / "posting.md" if (app_dir / "posting.md").exists() else (app_dir / "jd.txt")
        if not p_file.exists():
            sys.exit(f"No posting.md or jd.txt found in {app_dir}")
        plan = build_plan(p_file.read_text(encoding="utf-8", errors="replace"), label=args.app)
        out = args.out or (app_dir / "interview-study-plan.md")
        out.write_text(render_plan_md(plan), encoding="utf-8")
        print(json.dumps({"written": str(out), "decks": len(plan["decks"]), "not_covered": plan["not_covered"]}, indent=2) if args.json else f"[STUDY PLAN] {out} (decks={len(plan['decks'])}, not_covered={plan['not_covered']})")
        return 0
    if args.text:
        plan = build_plan(args.text, label="custom")
        if args.json:
            print(json.dumps(plan, indent=2))
        else:
            md = render_plan_md(plan)
            if args.out:
                args.out.write_text(md, encoding="utf-8")
            else:
                print(md)
        return 0
    sys.exit("Specify --app <slug> or --text \"<keywords>\"")


if __name__ == "__main__":
    sys.exit(main())
