# 08-search

Written by `/scrape`. Personal and git-ignored, except this README.

| File | Holds |
| --- | --- |
| `seen_jobs.json` | Every posting ever seen, keyed by `tools/job_key.py`: status (`new`, `triaged`, `skipped`, `failed-gate`, `expired`), fit, gate results with the posting's own quotes, and where it was found |
| `seen_jobs.backup-<date>.json` | A copy taken before each run's first write |
| `postings/<date>/<key>.txt` | Full texts of the postings read in a run |
| `runs/<date>-<cc>.md` | Each run's report: calls, counts per screening stage, failures, the short list |
| `harvest/` | `/harvest`: `plan.json` (discovery calls), `manifest.json` (every posting and its state), `postings/` (full texts), `details/` (extracted facts), `discovery/<date>/`, `INDEX.md`. `--repo` or `JD_HARVEST_DIR` moves it |
| `seen_jobs.json` entries with `targeted` | Results of `/scrape employer` and `/scrape referrals` runs |

`python tools/job_key.py --audit` checks the state file for keys that don't follow the key rule (it reports and never rewrites).
