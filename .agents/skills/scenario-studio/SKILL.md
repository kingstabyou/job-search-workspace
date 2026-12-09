---
name: scenario-studio
description: Synthesize deep business-domain bridges, distributed-systems architecture scenarios, and Sev-1 production incident war-room walkthroughs grounded in the candidate's career knowledge base. Triggers on: create a domain scenario, domain bridge, payments bridge, multi-tenant SaaS scenario, production incident war room, system design story.
---

# Domain Scenario & Incident War-Room Studio

## Purpose
Help candidates bridge their real production domain (e.g., trading, e-commerce, telecom, healthcare, logistics) to adjacent target domains (e.g., payments/ledgers, cloud infrastructure, multi-tenant SaaS, AI/AgentOps) and drill realistic Sev-1 production outages.

## Workflow
1. **Read Real Anchors:** Check `01-career-facts/knowledge-base/` and `01-career-facts/evidence-inventory.toml` for real transferable shapes (state machines, idempotency, batch pipelines, caching, RBAC, audit trails).
2. **Scaffold & Author Scenario (`04-playbooks/scenarios/<slug>.md`):**
   Run `python tools/retro_engine.py scaffold-scenario <slug> --domain "<Target Domain>"`, covering:
   - Domain Mental Model & Core Invariants (regulatory, latency, consistency, failure cost)
   - Honest Transfer Map (what carries over verbatim from your real work vs. where the analogy stops)
   - Reference Architecture & Data Model
   - 3 Realistic Failure / Incident Drills
   - Exact Interview Phrasing (*"My production experience is X; here is how that pattern maps to Y, and where Y differs..."*)
3. **War-Room Drills:** Launch generic Sev-1 simulations anytime via `python tools/dojo.py war-room --id 1..5` (backed by `study/war-rooms/sev1-scenarios.md`).

## Hard Rule
Scenarios build interview fluency ("I would"). They are NEVER claimable as past employment experience unless built and confirmed in `fact-ledger.md`.
