# Resume checker: what the services check, what we rebuilt, what we can't

`tools/resume_check.py` runs, in the open, the checks resume-scoring services and parser tests run, so a resume can be fixed before it is uploaded anywhere. `/apply` runs it after every build, as one part of the full check suite below. This file records what those services check, which checks run locally, and which can't, with the reason. Research from October 2026.

## How to run it

```bash
python tools/build_resume.py <company>_<role>                 # build first: the parse checks read the PDF
python tools/resume_check.py <company>_<role>                 # an application; matches against its posting.md
python tools/resume_check.py                                  # the master resume (02-resume/)
python tools/resume_check.py <app> --out 03-applications/<app>/resume-check.md
python tools/resume_check.py --tex T --pdf P --jd posting.txt # any files
python tools/resume_check.py <app> --terms my-terms.txt       # extra keyword vocabulary, one per line
python tools/resume_check.py --record "Resume Worded" 68 --checks "Quantify impact=fail;Repetition=4/10"
python tools/resume_check.py --calibrate                      # outside scores vs ours, per version
```

(`python3` on macOS/Linux.) Text extraction uses PyMuPDF (`pip install pymupdf`), Poppler's `pdftotext` (plain and `-layout`) and, after `cd tools/pdfjs && bun install` once, pdf.js grouped the way OpenResume's parser groups text, which catches words a parser fuses. Each one that is installed runs; with none, the parse checks are skipped and say so. For a template with another page goal, pass `--pages 2`.

**Keywords** are recognised from a built-in technology list (`TECH_TERMS`), spelling variants (`ALIASES`: "REST", "RESTful", "REST APIs" are one skill) and the skill names in `01-career-facts/skills.md`. Add your field's terms to `TECH_TERMS` or pass `--terms`. **Market keywords** count those terms across every posting `/scrape` saved (`08-search/postings/`) and every application's `posting.md`; the table appears once three or more postings name a term.

## The full check suite

"Check the resume" means every check below, not only the checker. `/apply` runs all of them for each application; `/apply master` and `/resume-review` run the ones marked for them. Report the results together.

| # | Check | Command or step | What it answers | Runs in |
| --- | --- | --- | --- | --- |
| 1 | Page goal | `python tools/build_resume.py <app>` (exit 3 when off) | Does it fit the template's page goal (`template.json`)? | every build |
| 2 | Resume checker | `python tools/resume_check.py <app> [--pages N]` | ATS parse through up to four extractors, impact, brevity (incl. bullets ending on a near-empty line), style, sections, posting and market keywords | every build |
| 3 | The PDF itself | Read the built PDF once | Layout, a heading stranded at the bottom of a page, anything the extractors can't see | every build |
| 4 | Recruiter search | `python tools/screen_sim.py search --details <folder> --pdf <pdf> --compare 02-resume/resume.pdf` (one posting); without `--details` across the harvest | Would a recruiter's Boolean search with the posting's required terms find it? Does a parser count enough years? | `/apply` (posting), `/apply master` and `/resume-review` (market, when a harvest exists) |
| 5 | AI grading | `screen_sim.py grade-prep`, `resume-grader` agents, `grade-report` (same `--details` for one posting) | How a HiredScore-style grader rates each qualification, with the resume line that proves it | `/apply`; across the market with `/screen-sim` |
| 6 | Recruiter's read | A fresh agent given only the PDF text and the posting | The fit a reader sees on the page, compared with the fit the facts support | `/apply` |
| 7 | Hiring-manager review | `/apply` Step 5 | Grounding audit of every date, number and scope word; what a hiring manager would doubt | `/apply` |
| 8 | Siloed-skills boundary | `python tools/divergence.py check --app <app>` | No registered application-only skill outside a skills line or on the master | when siloed skills are on |
| 9 | Bullet-bank gates | `python tools/bullet_bank.py` | Every alternative wording rests on confirmed facts and can't raise a checker finding | `/resume-review bullets` |
| 10 | Outside scores | `resume_check.py --record`, `--calibrate` | How our scores track Resume Worded, Jobscan and others on the same version | when the candidate uses one |
| 11 | ATS autofill | Upload to a real posting's form, stop before submitting | Which fields a closed parser fills wrong or leaves blank | by hand, for an important application |

Checks 4-6 turn misses into three kinds (`/screen-sim` Step 3): wording (the facts support it; fix the page), needs a fact (ask the candidate) and gap (gap tracker, never the page).

## What the services check

| Service | Paid? | What it scores | Published criteria |
| --- | --- | --- | --- |
| **Resume Worded** (Score My Resume, Targeted Resume) | Free score; Pro paid | 0-100 from 20+ checks in **Impact** (quantified results, action verbs, accomplishment wording, growth and leadership), **Brevity** (length, bullet count and length, filler) and **Style** (buzzwords, dates, contact details, pronouns, active voice, consistency, parse). 85+ is good. The targeted tool scores relevance to one posting. | Groups and scale only ([score guide](https://resumeworded.com/score-guide)) |
| **Jobscan** | Limited free scans | Match rate against one posting: hard skills weigh most, then education, job title, soft skills. **Exact forms** matter ("managed projects" doesn't match "project management"). Flags columns, tables, headers and footers, symbols, non-standard headings. Target 75%. | Partly ([tutorial](https://www.jobscan.co/jobscan-tutorial)) |
| **Rezi, Teal, Enhancv** | Freemium | Content and format checks; keyword match against a posting | Not published |
| **OpenResume** parser test | Free, open source | What a parser extracts: section titles as bold all-caps lines, then name, email, phone, location, URL, job title, company and dates with four-digit years found by feature scoring | Fully ([algorithm](https://www.open-resume.com/resume-parser)) |
| **Tech Interview Handbook** | Free | Highlightable text, no headers or footers, fonts of at least 10pt, standard headings, reverse chronological order, action plus quantified result, abbreviations spelled out, keywords mirrored without stuffing, one page | Fully ([guide](https://www.techinterviewhandbook.org/resume/)) |
| **XYZ / CAR / STAR** formula | Free | "Accomplished X as measured by Y by doing Z": a writing prompt, not a template | |

What is worth knowing about them:
- Resume Worded grades the writing; Jobscan grades the keyword match to one posting. Jobscan-style scoring nudges people toward keyword stuffing; this workspace never stuffs.
- The "75% of resumes are auto-rejected" claim has no solid source. In practice the ATS is a search engine for recruiters, and real automatic rejections come from **knockout questions** on the form (work authorization, location, years). The answers to those matter more than resume wording.
- Most ATSs license their parser from a few vendors (Textkernel, Daxtra, rChilli and others). They match patterns, so a layout quirk can put a line in the wrong field.

## What `resume_check.py` does about each

| Area (weight) | Checks | Modelled on |
| --- | --- | --- |
| **ATS parse** (25%) | Text from up to four extractors (PyMuPDF, `pdftotext`, `pdftotext -layout`, pdf.js grouped like OpenResume); unreadable glyphs and words run together; symbols drawn from math fonts (`$\sim$`, `$\rightarrow$`, `$|$`), which parsers drop or replace; page count against the goal (`--pages`); two-column layout; images; fonts under 10pt; email, phone, LinkedIn and location present as literal text; dates with four-digit years; date ranges written with an en or em dash (a Workday import has been seen dropping them); standard section names; project sub-headings that aren't sections | OpenResume, Jobscan formatting checks, Tech Interview Handbook |
| **Impact** (25%) | Share of bullets with a number (version numbers like "Java 8" don't count); bullets with no stated result; openers used more than twice; weak or duty openers; growth and soft-skill wording (leadership, collaboration, mentoring, communication, ownership, adoption) | Resume Worded Impact, XYZ formula |
| **Brevity** (15%) | Lines per bullet in the PDF (3+ flagged); bullets whose last line holds one or two words; words per bullet (32+); total words (400-700); bullets per role or project (3-6); total bullets; bullets with 3+ colons, semicolons or parentheses | Resume Worded Brevity |
| **Style** (15%) | Buzzwords; filler; pronouns; passive voice; em dashes; past tense for past roles; mixed date formats; -ise vs -ize spelling (match the market); acronyms never spelled out | Resume Worded Style |
| **Sections** (5%) | Experience, education and skills present; headline; unneeded sections (References, Objective, Hobbies) | Resume Worded Sections |
| **Keywords** (15%) | With a posting: hard-skill match, required terms weighted double, missing required terms, same-skill-different-wording cases, headline vs. posting title. Market: the 40 terms most asked for in saved postings, with whether the resume has each | Jobscan, Resume Worded relevance |

Scores are this tool's own (out of 10 per category, weights above); they approximate what the services reward and are not their numbers.

The tool **never rewrites**. A finding is fixed only with words the career facts support; a missing keyword the facts can't support is a gap for the application's `best-fit-plan.md`, never an edit.

## What it cannot do (and the nearest substitute)

| Can't do | Why | Nearest substitute |
| --- | --- | --- |
| Reproduce Resume Worded's or Jobscan's exact score | Their checks and weights are proprietary | Same categories with transparent weights, calibrated against the services' real scores: `--record` each outside score, `--calibrate` to compare (the version label is a hash of the PDF's text, so a score sticks to the exact words scored) |
| Run the real parsers inside Workday, Greenhouse, Lever, iCIMS or Taleo | Closed parsers, no public API | The ATS's own autofill on a real posting: upload, see which fields come out blank or wrong, stop before submitting |
| Predict how an ATS ranks a resume for a recruiter | Depends on each employer's configuration, the query and any AI grading enabled | Keyword coverage of the posting's required terms in their exact spelling, and four-digit years so experience can be counted |
| Judge how a human recruiter reads it | Needs people | The rules in the candidate's `resume-review-ledger.md`, built from real reviews; callbacks over time (`/outcome`) are the only ground truth |
| Supply missing numbers or outcomes | Not on file, and never invented | Bullets without a number or result become questions for the candidate; answers go to the fact ledger first |
| Close skill gaps | They are gaps in experience, not wording | `best-fit-plan.md` and real work, recorded in the fact ledger |
| Check grammar fully | No grammar model offline | `/apply`'s reviewer reads every bullet; a grammar tool on the exported text is a reasonable second pass |
| Get past knockout questions | They are form answers, not resume content | Answer work-authorization and location questions accurately (`framework/fit-framework.md` gates) |

Nothing is uploaded to an outside scoring service without the candidate's go-ahead: each upload shares the resume's personal data.
