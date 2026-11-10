# 01 - Career facts (personal, git-ignored)

The source of truth for everything an application or interview may claim. `/onboard` creates these files from the templates in `.claude/skills/onboard/templates/`:

| File | Holds |
| --- | --- |
| `profile.md` | Identity, contact, work authorization per country, languages, education, role list |
| `knowledge-base/<role-slug>.md` | One per past role: context, systems, scale, projects, operations, people, open questions |
| `fact-ledger.md` | One entry per claimable fact: status (`open` / `provisional` / `confirmed` / `superseded`), original and current wording, the candidate's confirming words, where it was used |
| `skills.md` | Every skill with its level, the defend test and its evidence |
| `targets.md` | Countries, cities, roles, sectors, must-haves and deal-breakers |
| `onboarding-state.md` | What's done and what to ask next |
| `evidence-inventory.toml` | One item per story, system, project or skill, pointing at the knowledge base and ledger; read in full by `tools/evidence_scan.py` (start: `templates/evidence-inventory.example.toml`, rules: `framework/evidence-scan.md`) |

Only this README is tracked by git.
