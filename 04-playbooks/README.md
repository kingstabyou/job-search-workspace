# 04-playbooks

Personal Retro-Architecture playbooks, business-domain scenarios, and hands-on Twin Labs. Personal and git-ignored, except this README.

| Folder | What lives here | Created by |
| --- | --- | --- |
| `retro-arch/` | Staff-level playbooks showing how a target technology (Kubernetes, Kafka, AWS, Redis, Terraform, gRPC, etc.) would have replaced or extended existing infrastructure at a prior employer, plus runnable starter configs in `manifests/` | `retro-architect` skill, `tools/retro_engine.py` |
| `scenarios/` | Business-domain bridges (e.g., trading -> payments, monolith -> multi-tenant SaaS) and customized Sev-1 incident walkthroughs | `scenario-studio` skill, `tools/retro_engine.py` |
| `labs/` | Runnable 2–4 hour Twin Labs proving a target skill in real code; once committed and verified, a lab can graduate from `[RETRO-ARCH]` to `[LAB]` in your fact ledger | `tools/retro_engine.py`, `tools/sync_bridge.py graduate-lab` |

**Hard boundary (`framework/three-lanes.md` & `framework/brain.md`):**
Everything in `retro-arch/` and `scenarios/` is design preparation — spoken in interviews as **"I would"** (hindsight / architecture design), never as past production work unless you actually built and shipped it.
