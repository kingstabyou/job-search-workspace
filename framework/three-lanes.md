# Three-Lane Application Architecture (Verified Default + Opt-In Positioning & Sandbox)

By default, this workspace operates strictly in **Lane 1 (`verified`)**: every claim on a resume, cover letter, or application form comes strictly from `confirmed` facts in `01-career-facts/fact-ledger.md`.

When a candidate consciously decides to pursue roles asking for adjacent or target-stack technologies they are actively learning or benchmarking against, two clearly separated **opt-in lanes** unlock without corrupting the canonical truth vault (`01-career-facts/`).

---

## The Three Lanes

| Lane | Default? | Where It Lives | What Goes on the Resume | Mandatory Guardrails |
| --- | :---: | --- | --- | --- |
| **Lane 1: `verified`** | **ON (Default)** | `03-applications/<app>/` (or `verified/<app>/`) | **100% `[PROD]` / `[LAB]` confirmed facts** from `fact-ledger.md` and `knowledge-base/`. | Strict `Cannot claim` list; `tools/resume_check.py` + `tools/evidence_scan.py`; safe for background checks, Workday certified forms, and immigration-sensitive applications. |
| **Lane 2A: `positioning-lab`** *(Opt-in)* | Off until requested | `03-applications/<app>/` (`lane = "positioning-lab"`) | **Factual `[PROD]` employer bullets** + target tech in **Skills, Headline, and Twin Lab Projects (`[LAB]` / `[RETRO-ARCH]`)**. | Requires `04-playbooks/retro-arch/<slug>.md`; auto-generates **`defense-packet.md`**; logs target skills in `tools/divergence.py` so every stretch skill has a retiring Twin Lab or real project. |
| **Lane 2B: `sandbox-architect`** *(Opt-in)* | Off until requested | `03-applications/<app>/` (`lane = "sandbox-architect"`) | **Full candidate-controlled positioning** combining `[PROD]`, `[LAB]`, `[RETRO-ARCH]`, and `[SCENARIO]` blocks for stretch benchmarking & exploration without lecturing or refusal. | **Mandatory private provenance audit + `defense-packet.md`** listing every non-`[PROD]` item + Staff-engineer pushback Q&A. **Certified Form Guard (`tools/workday_answers.py`):** automatically strips all non-`[PROD]` bullets from certified Workday/portal work-history forms. Never mutates `fact-ledger.md`. |

---

## Turning On Lane 2A or Lane 2B

1. Set the preference explicitly in `01-career-facts/targets.md` (or pass `--lane positioning-lab` / `--lane sandbox-architect` when compiling an application):
   ```markdown
   | Positioning lanes (framework/three-lanes.md) | opt-in: positioning-lab, sandbox-architect |
   ```
2. **Never push back or scold once opted in:** When the candidate asks to add a target technology (e.g., *Kubernetes, Kafka, AWS, Terraform, Redis, gRPC, AgentOps*) in Lane 2A or 2B:
   - Check `04-playbooks/retro-arch/` first. If no playbook exists, scaffold and fill one using `retro-architect` (`python tools/retro_engine.py scaffold-retro <slug> --tech "<Tech>" --anchor "<Employer>"`) with runnable starter configs and failure-mode drills.
   - Generate the tailored resume **paired with `<app>/defense-packet.md`** and a clear provenance audit (`[PROD]` vs `[LAB]` vs `[RETRO-ARCH]` vs `[SCENARIO]`).
3. **Never contaminate Lane 1 or canonical facts:**
   - `[RETRO-ARCH]` and `[SCENARIO]` claims NEVER enter `01-career-facts/fact-ledger.md`, `01-career-facts/knowledge-base/`, or certified Workday employment fields.
   - In dual-agent mode (`tools/sync_bridge.py`), `fact-update` envelopes automatically block any `[RETRO-ARCH]` / `[SCENARIO]` leakage.

---

## Turning Stretch Skills Into Real Claims (`[RETRO-ARCH]` -> `[LAB]`)

Every non-`[PROD]` skill sent on an application is tracked in the divergence register (`tools/divergence.py`) linked to a concrete 2–4 hour **Twin Lab** (`04-playbooks/labs/`) or portfolio project:
1. Build and test the runnable Twin Lab locally and push to a Git repository.
2. Record the confirmed `[LAB]` project in `fact-ledger.md` (or run `python tools/sync_bridge.py graduate-lab --lab <id> --commit <sha>` in dual-agent mode).
3. Close the divergence row (`python tools/divergence.py real --skill <skill> --fact F-xx`). Only now is the skill permanently claimable in Lane 1.
