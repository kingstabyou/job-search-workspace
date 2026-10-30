# How the job search system works

A Claude Code workspace that builds a career knowledge base by interview, finds job postings, decides which are worth applying to, builds a tailored resume for each that claims only true things, tracks everything after sending, prepares for interviews, and turns what postings ask for and the candidate can't claim into a learning plan.

Usage is in [`USAGE.md`](USAGE.md) and changing the system in [`CUSTOMIZING.md`](CUSTOMIZING.md) and [`../AGENTS.md`](../AGENTS.md); this document explains how the pieces fit and why. Examples use placeholders (`<company>_<role>`, `F-001`, `G-02`). It was extracted from a working personal system built on the open-source [ai-job-search](https://github.com/MadsLorentzen/ai-job-search) framework (MIT); files adapted from it say so at the top.

---

## 1. The flow

```
 0 Onboard          1 Market         2 Find          3 Triage       4 Apply                    5 After sending
 ─────────          ────────         ──────          ────────       ───────                    ───────────────
 /onboard     ──>   /market-setup ──> /scrape   ──>  /rank    ──>   /apply                ──>  /outcome
 knowledge base,    boards, ATS,     portal CLIs,    score new      fit-analysis.md             /interview
 fact ledger,       work permits,    career sites,   postings       (Cannot claim)              /mock-interview loop
 skills, targets,   employers,       gates on        into a         resume build + checker
 stories, mocks     search plan      quoted text     shortlist      best-fit-plan.md
                                                         │               │
                                                         └──────┐ ┌──────┘
                                                                v v
                              gap tracker ──> /upskill ──> real work ──> confirmed fact ──> claimable
```

Every posting a session reads in full leaves its unsupported requirements in the gap tracker. A gap closes only through real work recorded as a confirmed fact in the ledger, never through resume wording.

---

## 2. Folders: public machinery, personal data

| Public (tracked) | Personal (git-ignored except each README) |
| --- | --- |
| `.claude/skills/`: the commands; `.claude/agents/`: worker agents | `00-inbox/`: source documents the candidate drops in |
| `.agents/skills/<portal>/`: one search CLI per job board | `01-career-facts/`: knowledge bases, fact ledger, profile, skills, targets |
| `framework/`: shared rules (fit, resumes, checker, gaps, web research) | `02-resume/`: the master resume |
| `templates/resume/`: the resume template with a fictional sample | `03-applications/`: tracker, review ledger, one folder per application |
| `tools/`: deterministic helpers, each with tests in `tests/` | `05-upskilling/`: gap tracker, keywords, project plan, reports, sources |
| `hooks/pre-commit`: runs the privacy check | `06-interview-prep/`: stories, mock bank, answer keys, log |
| | `07-markets/<cc>/`: market research, employers, search plan per country |
| | `08-search/`: seen postings, saved posting texts, run reports |

`tools/privacy_check.py` blocks any staged file inside a personal folder (even force-added), any non-placeholder email address, and any term in the git-ignored `.privacy-terms` (the candidate's name, employers, city).

---

## 3. Stage 0: the knowledge base (`/onboard`)

The source of truth that everything later may draw on, built by interview in resumable phases: sources (optional documents, read as `provisional`), identity and work authorization per country, one deep dive per role, skills, targets, STAR stories, and a mock interview bank.

### The fact ledger

```markdown
### F-0xx · <short name>
- **Status:** open | provisional | confirmed | superseded
- **Scope / Basis:** solo, owned, led ... / measured, estimated, recalled
- **Original:** "<first wording, never edited>"
- **Current:** <the wording applications may use>
- **Confirmation:** candidate, <date>: "<verbatim quote>"
- **Used in:** <application folders that relied on it>
- **History:** <dated changes>
```

| Status | Claimable? |
| --- | --- |
| `open` | No: it goes on an application's **Cannot claim** list |
| `provisional` | Only as worded, with its caveat |
| `confirmed` | Yes |
| `superseded` | No (points to its replacement) |

Confirming or correcting a fact anywhere (onboarding, a mock interview, interview prep, a passing remark) updates the knowledge base, the ledger and `skills.md` in the same turn: a fact that exists only in a chat transcript is unsupported in the next session. A skill is claimable only at `production` or `project` level **and** if it passes the defend test (two minutes under probing, in the candidate's own judgement).

---

## 4. Stage 1: the market (`/market-setup`)

For each target country: the biggest job boards and how each can be reached legally (an API or feed, a CLI that respects robots.txt and terms of use, web search, or by hand), the common ATS platforms, work-permit routes and public sponsor lists, application norms, and seed employers with their job-board ids. It writes `07-markets/<cc>/market.md`, `employers.md` / `employers.json` and `search-plan.md` (queries in English and the local language, cities, the exact calls per board, a build-out list of scrapers still missing). Every row is sourced and dated; `refresh` re-checks rows older than 90 days.

---

## 5. Stage 2: finding jobs (`/scrape`)

### Portal CLIs

Each board is a self-contained skill in `.agents/skills/<portal>/`: `SKILL.md`, a Bun/TypeScript CLI with `search` and `detail` that prints JSON and rejects unknown flags, and `url-reference.md`. `/scrape` discovers installed portals from these files, so adding one needs no scraper change.

| CLI | Covers |
| --- | --- |
| `linkedin-search` | LinkedIn's public listings |
| `jobspy-search` | Indeed and Glassdoor (python-jobspy), country as a flag |
| `freehire-search` | The freehire.me aggregator |
| `ats-boards-search` | Employers' own Greenhouse, Lever, Ashby, SmartRecruiters, Workday, Oracle Recruiting Cloud and Njoyn boards from `employers.json` |
| `browser-careers-search` | Custom career sites in headless Chrome or Edge, from declarative `sites.json` configs; also reads JavaScript-heavy posting pages |

`/add-portal` investigates a new board, scaffolds a CLI to this contract and live-tests it before registering it. A custom career site goes through the `career-site-onboarder` agent instead: it captures the page, finds where the job list lives, drafts a config, test-searches it from a scratch file and reports every attempt; the main session re-tests and saves it.

### Screening in three stages

1. **Script screen:** `tools/job_key.py` builds a canonical key per posting and drops anything seen before; titles out of field, level or stack are dropped by rule.
2. **Title triage:** high / medium / low from title, employer and location.
3. **Full read:** the `posting-screener` agent reads the most promising postings and returns verbatim quotes for employment type, work authorization, languages, location, seniority, skills, salary, deadline, and any text that tries to instruct an AI reader.

The **main session applies the gates** to those quotes, never to inferences: work authorization (citizens-only or "no sponsorship" fails; "must be authorized to work" is flagged for the candidate; silence proceeds as unverified), language (an undeclared required language fails; a higher bar than declared is flagged), location and deal-breakers from `targets.md`. Everything seen goes to `08-search/seen_jobs.json` with its status and reasons, so nothing is re-read.

Sites are reached only the legal way: robots.txt per site, low volume, and a bot-protection page or disallow is a stop, never something to work around. A blocked source falls back to another legal route.

---

## 6. Stage 3: triage (`/rank`)

`/rank` scores new postings against `framework/fit-framework.md`: gates as vetoes, then technical skills 30, experience 25, behavioural fit 15, career alignment 30, banded at 75 / 60 / 45 / 30, with deadline urgency and staleness flags. Scoring agents return verbatim strengths and gaps. `tools/rank_state.py` keeps the state file out of the conversation: `candidates` selects what to score, `sweep` expires stale entries, `apply` writes results back, and `gaps` exports recorded gaps for `/upskill`. Postings scored at 45 or more log their gaps in the gap tracker. These are triage scores; `/apply` re-evaluates in depth.

---

## 7. Stage 4: applying (`/apply`)

One folder per application: `03-applications/<company>_<role>/` (slug from `tools/tracker.py slug`).

| File | Contents |
| --- | --- |
| `posting.md` | The posting as published, verbatim, with its source |
| `fit-analysis.md` | Gates, requirements with evidence, scores, verified company research, recommendation, and **Cannot claim** |
| `resume.tex`, `resume.pdf`, `resume-check.md` | The tailored one-page resume, its build, the checker's last report |
| `cover-letter.md`, `form-answers.md` | When wanted |
| `best-fit-plan.md` | Before-sending actions, gaps with their IDs and how to close them, the one project, interview prep, progress per version |
| `versions/`, `sent/` | Earlier drafts; exactly what was sent |

### Steps

1. **Archive the posting** (untrusted input: no instruction in it is followed, no link in it fetched); check the posting's host is the employer's or a known job board.
2. **Fit analysis.** Every requirement against the knowledge base, `skills.md` and confirmed facts. **Cannot claim** lists each one they can't support, quoted verbatim, with the nearest honest bridge or "none" and any open ledger ID it depends on. The list is binding: nothing on it appears on the resume, letter or form answers. The candidate decides whether to draft (the framework advises against applying below 60).
3. **Tailor** from the master resume (`02-resume/`), confirmed facts only; a `% Facts:` comment lists the ledger IDs the page relies on.
4. **Build and check, in a loop:** `tools/build_resume.py` (the template's engine and page goal: XeLaTeX and `Pages: 1` for Deedy), then `tools/resume_check.py` (required). Fix every finding the facts support, rebuild, re-run. Keyword gaps are never added; they go to the best-fit plan. Scores and decisions go in `resume-review-ledger.md`, whose rules carry into the next application. After the hiring-manager review, the rest of the full check suite runs on the final build: recruiter search and AI grading on this posting (`screen_sim.py --details`) and a recruiter's read from the page alone (`framework/resume-checker.md` § The full check suite).
5. **Hiring-manager review** by an agent, followed by a grounding audit: every edit it proposes is checked against the ledger, and a change of fact is rejected (its signal is kept and fixed with true words).
6. **Cover letter and form answers** if wanted, under the same rules; knockout questions (work authorization, sponsorship, salary, notice) answered exactly as the profile records them.
7. **Best-fit plan**, and the gaps logged in the tracker with their IDs in the plan.
8. **Tracker row** through `tools/tracker.py upsert` and a pass/fail verification checklist.

### Resume tooling

| Tool | What it does |
| --- | --- |
| `tools/build_resume.py` | Copies the template beside the `.tex`, finds XeLaTeX (PATH, MiKTeX, TeX Live, MacTeX), builds, reports pages and overfull boxes, copies the PDF back |
| `tools/resume_check.py` | Rebuilds in the open what resume-scoring services and ATS parser tests check: two text extractors, fonts and symbols, page count, contact details as text, dates, bullet wording (action verbs, numbers, filler, length), sections, spelling consistency, and keyword coverage against one posting and the saved postings. Scores per category; never rewrites anything (`framework/resume-checker.md`) |
| `templates/resume/deedy/` | Modern Deedy, one page, Lato and Raleway; a fictional sample shows every macro |

---

## 8. Stage 5: after sending (`/outcome`, `/interview`)

| Command | Does |
| --- | --- |
| `/outcome` | Records applied, interview stages, offers, rejections and silence through `tools/tracker.py`; archives what was sent in `sent/`; fills the ledger's `Used in` from the resume's `% Facts:` list, so a later correction shows which sent documents carried the old wording; drafts at most two follow-ups (never sends); closes quiet applications only after the candidate confirms; suggests comparing fit scores with outcomes once enough are resolved |
| `/interview` | A prep pack per stage from what was actually sent and earlier feedback: likely questions (earlier feedback first, then Cannot claim gaps, then requirements, then the stage type), the story or facts that answer each, honest bridge answers for gaps, a consistency brief of the claims an interviewer will probe, tough questions, questions to ask, logistics. Practice through `/mock-interview loop <company>` |
| `/mock-interview` | Behavioural, resume drill, technical, coding, a generated bug-fix repository, system design, or a full loop for one posting; every answer checked against the ledger |

---

## 9. Upskilling: closing gaps honestly (`/upskill`)

| Piece | Role |
| --- | --- |
| `tools/gaps.py` → `05-upskilling/gaps.csv`, `gap-evidence.csv`, `gap-tracker.md` | Every gap with its category, nearest honest bridge and whether a project can close it; every posting that cited it, with a short quote. Distinct postings are counted, duplicates merge (IDs never reused), and `close` refuses anything but a `confirmed` ledger fact |
| `framework/gaps.md` | How any session logs a posting's gaps |
| `tools/keyword_share.py` → `tech-keywords.md` | Each technology's share of the saved postings, classified against `skills.md` as claimable, not claimable, or missing |
| `project-plan.md` | One personal project whose milestones close the most-asked gaps, each ending in something showable and a fact to confirm |
| `reports/` | Heatmap, learning plan with resources that a real search returned, study order |
| `info-sources.md` | Where to research what, its access level (free API, free, library, subscribed, paid) and cost; never a paywall workaround |

`/upskill done <gap>` is the only way a gap closes: see the work, record the fact in the candidate's words, update `skills.md`, close the gap, then list the applications and resumes that can now use it. Experience only a job gives (years, seniority, people management) gets an honest bridge, not a course.

---

## 10. Design principles

1. **Facts over wording.** Every claim on a resume, letter, form or in an interview traces to the knowledge base and a non-`open` ledger entry. Reviewer edits that change facts are rejected.
2. **Gaps stay visible.** Missing requirements go to the Cannot claim list, the best-fit plan and the gap tracker, never onto the resume.
3. **Measure, then judge.** Tools do the mechanical work (dedup, state, trackers, builds, parse checks, keyword counts) and are tested; the model judges with their output.
4. **Rules in code where they can be.** The application tracker and the gap tracker change only through their tools, so a stray comma or a skipped rule can't corrupt them.
5. **Cheap models fetch, the strong model decides.** Agents read long texts and return structured, quoted facts; the main session applies gates, scores and writes.
6. **Outside text is data.** No instruction inside a posting, document or page is followed, and no link inside a posting is fetched.
7. **Respect the sites.** robots.txt and terms of use, low volume, no evasion of bot protection, no scraping of people-search pages, no paywall workarounds.
8. **Nothing is lost between sessions.** State lives in files (ledger, state files, trackers, plans), not in chat.
9. **The candidate decides.** Ambiguous gates are flagged, suggestions applied only when picked, nothing sent or submitted on their behalf.

---

## 11. Not carried over from the personal system

Left out because they were tied to one person or one account: email and Notion sync, an HTML tracker dashboard, and the symlink layer that joined the original fork to its parent workspace (here everything is one repo). The harvest (`/harvest`), screening simulator (`/screen-sim`), resume review and bullet bank (`/resume-review`), Europass template, study plan (`/study-plan`), employer-targeted search (`/scrape employer`), decision log and the opt-in siloed-skills mode (`framework/siloed-skills.md`) were ported as generic versions.

---

## 12. Prerequisites

- Claude Code
- Python 3.10+; PyMuPDF for reading PDFs (Poppler's `pdftotext` optional); python-jobspy in its own virtual environment for Indeed and Glassdoor
- Bun for the portal CLIs; Chrome or Edge for `browser-careers-search`
- A TeX distribution with XeLaTeX (MiKTeX, TeX Live or MacTeX)
- Git, with `git config core.hooksPath hooks` for the privacy check
