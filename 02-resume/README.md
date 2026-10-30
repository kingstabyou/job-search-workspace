# 02-resume

Your master resume. Personal and git-ignored, except this README.

| File | What | Written by |
| --- | --- | --- |
| `resume.tex` | The master: every application starts from it | `/apply master` (from `templates/resume/deedy/resume.tex`, every line replaced with your confirmed facts) |
| `resume.pdf` | Its build | `python tools/build_resume.py` |
| `resume-europass.tex`, `.pdf` | Optional Europass CV for markets that expect it | `/apply master` with `--template europass` |
| `bullet-bank.json`, `bullet-bank.md` | Alternative wordings per bullet, scored and gated | `/resume-review bullets`, `python tools/bullet_bank.py` |
| `resume-check.md` | The latest checker report | `python tools/resume_check.py --out 02-resume/resume-check.md` |

Every claim traces to `01-career-facts/`; rules in `framework/resume-rules.md`.
