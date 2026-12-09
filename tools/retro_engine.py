#!/usr/bin/env python3
"""Retro-Architecture Playbook, Domain Scenario & Defense Packet Engine (Opt-In Lanes 2A/2B).

Scaffolds Staff-level Retro-Architecture playbooks (`04-playbooks/retro-arch/`), business-domain
scenarios (`04-playbooks/scenarios/`), and generates mandatory Pre-Interview Defense Packets
(`defense-packet.md`) whenever a candidate opts into Lane 2A (`positioning-lab`) or Lane 2B
(`sandbox-architect`) per `framework/three-lanes.md`.

Usage:
  python tools/retro_engine.py scaffold-retro <slug> --tech "<Tech>" --anchor "<Employer>"
  python tools/retro_engine.py scaffold-scenario <slug> --domain "<Domain>"
  python tools/retro_engine.py list
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def scaffold_retro(slug: str, tech: str, anchor: str = "Prior Employer", root: Path = ROOT) -> Path:
    d = root / "04-playbooks" / "retro-arch"
    d.mkdir(parents=True, exist_ok=True)
    (d / "manifests" / slug).mkdir(parents=True, exist_ok=True)
    target = d / f"{slug}.md"
    if target.exists():
        return target
    content = (
        f"# Retro-Architecture Playbook: {tech} on {anchor}\n\n"
        f"> **Provenance:** `[RETRO-ARCH]` (Design Hindsight & Twin-Lab Blueprint — NEVER claim as past production unless built and confirmed in `fact-ledger.md`.)\n"
        f"> **Created:** {dt.date.today().isoformat()} | **Starter Manifests:** `04-playbooks/retro-arch/manifests/{slug}/`\n\n"
        f"## 1. Confirmed Production Baseline (`[PROD]`)\n"
        f"- Real system anchored from `01-career-facts/knowledge-base/`: *(fill real architecture, throughput, latency, failure cost)*\n\n"
        f"## 2. Target {tech} Replacement Architecture\n"
        f"- **Phase 1 (High ROI / Low Risk):** *(what moves to {tech} first)*\n"
        f"- **What Stays Untouched on Day 1 (and Why):** *(stateful or legacy components you deliberately leave alone)*\n\n"
        f"## 3. Production-Grade Starter Configs (`manifests/{slug}/`)\n"
        f"- *(Add runnable YAML/HCL/Docker configs with probes, budgets, retries, and resource caps)*\n\n"
        f"## 4. Five Failure Modes & Debugging War Stories\n"
        f"1. **Failure Mode 1:** *Symptom -> Root Cause -> Exact Fix*\n"
        f"2. **Failure Mode 2:** *Symptom -> Root Cause -> Exact Fix*\n"
        f"3. **Failure Mode 3:** *Symptom -> Root Cause -> Exact Fix*\n\n"
        f"## 5. Hostile Staff-Engineer Pushback Q&A\n"
        f"- **Q:** *\"Walk me through an outage you hit with {tech}.\"*\n"
        f"- **Honest Framing:** Distinguish clearly between confirmed `[PROD]` work and what you designed/tested in your local Twin Lab (`\"I would...\"`).\n\n"
        f"## 6. 2-4 Hour Runnable Twin Lab Spec (`04-playbooks/labs/{slug}-twin/`)\n"
        f"- Build a minimal runnable simulator with automated integration tests, push to Git, then graduate `[RETRO-ARCH]` -> `[LAB]`.\n"
    )
    target.write_text(content, encoding="utf-8")
    return target


def scaffold_scenario(slug: str, domain: str, root: Path = ROOT) -> Path:
    d = root / "04-playbooks" / "scenarios"
    d.mkdir(parents=True, exist_ok=True)
    target = d / f"{slug}.md"
    if target.exists():
        return target
    content = (
        f"# Domain & Distributed-Systems Scenario: {domain}\n\n"
        f"> **Provenance:** `[SCENARIO]` (Interview fluency — speak as `\"I would\"`, never as past employment history.)\n"
        f"> **Created:** {dt.date.today().isoformat()}\n\n"
        f"## 1. Core Domain Invariants\n"
        f"- *(Consistency guarantees, latency targets, regulatory/audit requirements, idempotency rules)*\n\n"
        f"## 2. Honest Transfer Map (Your Real Work -> {domain})\n"
        f"- **What carries over directly:** *(name real systems from `01-career-facts/evidence-inventory.toml`)*\n"
        f"- **Where the analogy stops:** *(state explicitly what is different in {domain})*\n\n"
        f"## 3. Reference Architecture & Data Model\n"
        f"- *(API contract, state machine, storage engine, async boundaries)*\n\n"
        f"## 4. Three Failure & Recovery Drills\n"
        f"1. *(Partial write / duplicate callback / downstream timeout)*\n"
    )
    target.write_text(content, encoding="utf-8")
    return target


def generate_defense_packet(label: str, model: dict, out_path: Path) -> Path:
    """Emit mandatory Pre-Interview Defense Packet for Lane 2A/2B builds."""
    lane = model.get("lane", "positioning-lab")
    non_prod: list[dict] = []
    for r in model.get("experience", []):
        for b in r.get("bullets", []):
            if isinstance(b, dict) and b.get("provenance", "prod") != "prod":
                non_prod.append({"where": r["company"], "id": b.get("id", "?"), "provenance": b["provenance"], "playbook": b.get("playbook", ""), "text": b["text"]})
    for p in model.get("projects", []):
        if p.get("provenance", "prod") != "prod":
            non_prod.append({"where": f"Project: {p['name']}", "id": p.get("id", "?"), "provenance": p["provenance"], "playbook": p.get("playbook", ""), "text": " ".join(p.get("bullets", []))})

    lines = [
        f"# Pre-Interview Defense Packet: `{label}`",
        "",
        f"- **Lane:** `{lane}` · **Generated:** {dt.date.today().isoformat()}",
        "- **Background-Check & Certified-Form Separation Rule:** Never submit `[RETRO-ARCH]` or `[SCENARIO]` claims inside certified Workday employment history forms. `tools/workday_answers.py` strips them automatically.",
        "",
        "## 1. Non-`[PROD]` Items Present on This Resume",
        "",
    ]
    if non_prod:
        for item in non_prod:
            pb = f" -> Playbook: `{item['playbook']}`" if item["playbook"] else ""
            lines.append(f"- **`{item['id']}` (`[{item['provenance'].upper()}]` · {item['where']}):** {item['text'][:180]}{pb}")
    else:
        lines.append("- No non-`[PROD]` employer bullets; review target skills listed in Technical Skills against `tools/divergence.py`.")

    lines += [
        "",
        "## 2. Interview Defense Checklist",
        "- Separate clearly: *\"In production at [Employer], we ran X. When designing/prototyping Y in my lab, here is how I handle [failure mode]...\"*",
        "- Before the interview, run `python tools/prep_brief.py <app> --stage tech` to review your Submitted-PDF Consistency Brief.",
    ]
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return out_path


def list_playbooks(root: Path = ROOT) -> dict:
    retro = sorted(p.name for p in (root / "04-playbooks" / "retro-arch").glob("*.md")) if (root / "04-playbooks" / "retro-arch").exists() else []
    scen = sorted(p.name for p in (root / "04-playbooks" / "scenarios").glob("*.md")) if (root / "04-playbooks" / "scenarios").exists() else []
    return {"retro_arch": retro, "scenarios": scen}


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Retro-Architecture Playbook & Scenario Engine")
    ap.add_argument("--root", type=Path, default=ROOT)
    sub = ap.add_subparsers(dest="cmd", required=True)

    p_r = sub.add_parser("scaffold-retro")
    p_r.add_argument("slug")
    p_r.add_argument("--tech", required=True)
    p_r.add_argument("--anchor", default="Prior Employer")

    p_s = sub.add_parser("scaffold-scenario")
    p_s.add_argument("slug")
    p_s.add_argument("--domain", required=True)

    sub.add_parser("list")
    args = ap.parse_args(argv)
    if args.cmd == "scaffold-retro":
        p = scaffold_retro(args.slug, args.tech, args.anchor, args.root)
        print(json.dumps({"created": str(p)}, indent=2))
    elif args.cmd == "scaffold-scenario":
        p = scaffold_scenario(args.slug, args.domain, args.root)
        print(json.dumps({"created": str(p)}, indent=2))
    elif args.cmd == "list":
        print(json.dumps(list_playbooks(args.root), indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
