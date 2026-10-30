# 03-applications

One folder per application, plus the tracker and shared records. Personal and git-ignored, except this README.

| Path | Holds | Written by |
| --- | --- | --- |
| `tracker.csv` | Every application: date, company, role, channel, status, fit, files, source, deadline | `tools/tracker.py` only (from `/apply`, `/outcome`) |
| `resume-review-ledger.md` | Every resume review and checker run, each suggestion and its decision, and the rules they leave behind | `/apply` |
| `resume-scores.csv` | Outside resume scores beside the checker's, for calibration | `tools/resume_check.py --record` |
| `screening/` | `/screen-sim`: optional `families.json` (title families), and per run `<label>/batches/` and `<label>/grades/` | `tools/screen_sim.py`, `resume-grader` agents |
| `company-research/<company>.json` | Company research cache, 30 days (`framework/fit-framework.md` § Company research) | `/apply`, `/interview` |
| `<company>_<role>/` | One application (below) | `/apply`, `/outcome`, `/interview` |

Inside an application folder (name from `python tools/tracker.py slug --company C --role R`):

| File | What |
| --- | --- |
| `posting.md` | The posting as published, verbatim |
| `fit-analysis.md` | Gates, requirements with evidence, scores, research, recommendation, **Cannot claim** |
| `resume.tex`, `resume.pdf`, `resume-check.md` | The tailored resume, its build, the latest checker report |
| `cover-letter.md`, `form-answers.md` | When wanted |
| `best-fit-plan.md` | Before-sending actions, gaps and how to close them, the one project, interview prep, progress |
| `versions/` | Earlier resume versions |
| `sent/` | Exactly what was sent (`/outcome`) |
| `outcome.md`, `followup-<date>.md`, `interview-prep-<stage>.md` | `/outcome` and `/interview` |

`/rank` reads `tracker.csv` only to leave out postings already applied to.
