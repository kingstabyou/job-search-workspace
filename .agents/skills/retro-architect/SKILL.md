---
name: retro-architect
description: Curate deep Staff-level Retro-Architecture replacement playbooks, runnable starter manifests, failure-mode war stories, 2-4h Twin Lab specs, and Pre-Interview Defense Packets for any target technology anchored to the candidate's real past employers. Triggers on: add Kubernetes/Kafka/AWS/Terraform/Redis/gRPC to resume, how would X have replaced my past infra, retro-architecture playbook, twin lab spec, defense packet.
---

# Retro-Architecture Playbook & Twin Lab Skill (Opt-In Lanes 2A / 2B)

## Purpose
When a candidate explicitly asks to position for a target technology they have not yet shipped in production (opt-in `framework/three-lanes.md`), never refuse or scold. Instead, ground the positioning in deep, defensible engineering architecture anchored to a real system from `01-career-facts/knowledge-base/`.

## Workflow
1. **Anchor to Real Production Reality:** Read the relevant employer section in `01-career-facts/knowledge-base/` to extract the real architecture, constraints, scale, and bottlenecks.
2. **Scaffold & Fill the Playbook (`04-playbooks/retro-arch/<slug>.md`):**
   Run `python tools/retro_engine.py scaffold-retro <slug> --tech "<Tech>" --anchor "<Employer>"`, then complete all 7 Staff-level sections:
   - Real Production Baseline (`[PROD]` facts only)
   - Target Architecture Replacement (what moves in Phase 1 vs. what stays untouched and why)
   - Production-Grade Starter Manifests/Configs (`04-playbooks/retro-arch/manifests/<slug>/`)
   - 5 Failure Modes & Debugging War Stories (with exact symptoms, root causes, and fixes)
   - Hostile Staff-Engineer Pushback Q&A (explicitly separating *"In production we ran X"* from *"I would design Y"*)
   - 2–4 Hour Runnable Twin Lab Spec (`04-playbooks/labs/<slug>-twin/`) to graduate `[RETRO-ARCH]` -> `[LAB]`
   - Background-Check & Certified-Form Separation Rule
3. **Register & Protect:**
   - Log target skills in `tools/divergence.py` if added to an application resume.
   - Generate `<app>/defense-packet.md` via `python tools/retro_engine.py defense <app>`.
   - **Hard Boundary:** Never write `[RETRO-ARCH]` claims into `01-career-facts/fact-ledger.md` or certified Workday work-history forms.
