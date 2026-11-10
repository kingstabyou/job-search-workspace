# 05-upskilling

What postings ask for that the career facts can't support yet, and the plan to close it honestly. Personal and git-ignored, except this README.

| File | What | Written by |
| --- | --- | --- |
| `gaps.csv`, `gap-evidence.csv` | Every gap, and every posting that cited it | `tools/gaps.py` only (from `/rank`, `/apply`, `/upskill`; `framework/gaps.md`) |
| `gap-tracker.md` | Readable view of both, regenerated on every change | `tools/gaps.py` |
| `tech-keywords.md`, `keyword-share-<date>.csv` | Each technology's share of saved postings: claimable, earned by the plan, or missing | `/upskill keywords` (`tools/keyword_share.py`) |
| `project-plan.md`, `projects/` | The current personal project and its milestones; earlier plans | `/upskill project`, `/upskill done` |
| `reports/report-<date>[-<posting>].md` | Heatmap, learning plan, study order | `/upskill` |
| `divergence.csv`, `resume-divergence.md` | Opt-in siloed skills: what each application lists beyond the facts, and the to-do to make it real (`framework/siloed-skills.md`) | `tools/divergence.py` only (from `/apply`, `/outcome`, `/upskill done`) |
| `tech-bridges.toml`, `tech-bridges.md` | Technology families: the same shape on a different stack, the line to say, what earns the real thing (start: `templates/tech-bridges.example.toml`) | by hand; the `.md` by `evidence_scan.py bridges` |
| `upskill-priority.md` | What to learn next, priced by how many postings it unlocks | `evidence_scan.py market` |
| `info-sources.md` | Where to research what, its access and cost; never a paywall workaround | `/upskill`, every research step |

A gap closes only when the work is recorded as a `confirmed` fact in `01-career-facts/fact-ledger.md` (`/upskill done`).
