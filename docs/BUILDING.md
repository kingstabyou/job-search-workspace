# Building and extending the workspace

`ARCHITECTURE.md` says what each part does, and `CUSTOMIZING.md` has recipes for common changes. This file says **how each part was built and why**, so the next person (or agent) can extend it the same way. Every component here began in one candidate's personal job search, was used on real postings for weeks, and was then extracted with the personal content removed. The sections keep what was learned; none of them carry that candidate's data.

## The method every component follows

1. **Start from a real need in a real session.** Each tool exists because a manual step was repeated or got something wrong: postings re-read, a keyword added that the facts didn't support, a score that couldn't be reproduced.
2. **Put the mechanics in a tool and the judgment in a skill.** Anything countable (dedup keys, page counts, keyword matches, ledger statuses, tracker rows) is a Python tool that prints JSON and has tests. Anything that needs reading or judgment (is this the right posting, is this rewrite true) is a skill or a Haiku agent, and records its result *through* the tool.
3. **One writer per file.** A tracker, register or manifest is written only by its tool; the Markdown view is generated. That keeps sessions, agents and the candidate from overwriting each other.
4. **Truth gates live in code where they can.** `gaps.py close`, `bullet_bank.py` and `divergence.py real` refuse a fact that isn't `confirmed` in the ledger; `divergence.py check` refuses a siloed skill in a bullet. A rule in prose gets forgotten in a long session; a refusal doesn't.
5. **Personal data is a path, not a field.** Tools read and write only the personal folders (git-ignored, blocked by `tools/privacy_check.py`). Anything market- or person-specific is read from a file there (`plan.json`, `families.json`, `bullet-bank.json`, `targets.md`), never hard-coded.
6. **Extract by porting, then generalize.** Port scripts copied the personal tool, replaced each personal path and value, and asserted that no personal term was left. Tests use fictional data ("Alex Example", Northwind, Contoso).
7. **Record decisions.** `decision-log.md` (`framework/decision-log.md`) holds what was tried and dropped, so nobody repeats it.

## Harvest (`/harvest`, `tools/harvest.py`, `jd-worker` agent)

**Problem.** `/scrape` reads only the most promising postings in full. Keyword shares, the checker's market table and the screening simulator need *every* posting in a window, read in full, with its requirements extracted.

**Design.** A manifest (`08-search/harvest/manifest.json`, file-locked) holds one record per posting with a state: `pending → fetched → extracted`, or `needs_recover → unrecoverable`, plus `claimed` while an agent holds it. The tool does the mechanical fetches (portal `detail` commands, one lane per portal, polite spacing, robots.txt checks). Haiku `jd-worker` agents take batches: they confirm the saved text is the right posting, extract its facts, or find another legal copy, and record every result through the tool. An interrupted run loses nothing.

**Decisions.**
- Discovery reads `plan.json`, which `/harvest` writes from the market's search plan. The personal version hard-coded one country's boards. Moving them to data was the main generalization.
- Seeded from `/scrape`'s seen postings. New finds go only to the manifest, so `seen_jobs.json` keeps a single writer.
- A board whose pages refuse fetching is filled from a search API that returns the same posting's text, matched on its URL or job key. There is never a stealth fetch.

**Pitfalls.** Cookie banners and listing pages saved as postings (the agents check for them). Aggregator dates are sometimes the crawl date. Some boards answer every fetch with a bot challenge: route around them, don't retry.

**Extend.** A new board needs a portal CLI (`/add-portal`) and a call in `plan.json`. A new extracted field needs a manifest field, the extract command and the `jd-worker` instructions changed together.

## Screening simulation (`/screen-sim`, `tools/screen_sim.py`, `resume-grader` agent)

**Problem.** A resume checker scores wording. It doesn't say whether a recruiter's search finds the resume, or how an AI grader rates it against each posting.

**Design.** Two published mechanisms, simulated on the harvested postings.
- **Recruiter search:** the resume's PDF text layer is matched against each posting's required terms, Boolean-style, with years of experience computed the way a parser would (whole years per date span).
- **AI grading:** Haiku `resume-grader` agents grade each qualification as met, partly met or unmet, quoting the resume line that proves it, in the style of Workday HiredScore. The tool turns grades into A-D and a report.

**Decisions.**
- Title families (which postings count) are built-in defaults, overridable in `03-applications/screening/families.json`.
- Postings that exclude permit holders are skipped by default for a candidate who needs sponsorship.
- Misses are sorted into wording, needs-a-fact or gap. Only wording changes the resume.

**Finding.** A skill that appears only in a skills line reads as *partly met* to the grader. It helps keyword search, not AI grades. That shaped the siloed-skills rules.

**One application.** `--details <folder>` runs both mechanisms on postings the candidate chose (`/apply` Step 5b writes the posting in the harvest's details format). The personal version needed a wrapper script that swapped the harvest folder; the flag replaces it and skips the title and gate filters, since the candidate already chose to apply.

**Extend.** Another grader style needs a new rubric in the agent and a new grade rule in the tool, with a test of the rule.

## Resume review and bullet bank (`/resume-review`, `tools/bullet_bank.py`)

**Problem.** Outside reviews (Resume Worded, Jobscan, people) arrived as unstructured advice. Some of it would have changed facts.

**Design.** Every finding becomes one of four kinds:
- **mechanical:** an exact edit;
- **wording:** a rewrite citing its fact;
- **needs a fact:** a question for the candidate;
- **gap:** logged, with no resume change.

Nothing is applied before the candidate approves, and before and after scores go to the review ledger. The bullet bank keeps 3-5 true wordings per achievement in `02-resume/bullet-bank.json`. It scores them with the checker's own word lists (number, result word, who benefited, opener, skimmability) plus a judged "human" score, and gates them with the checker's per-bullet rules. A variant that passes the gates can't raise a checker finding.

**Decisions.**
- The impact score only gives "result" credit for the checker's outcome words, because a result told any other way still failed the checker.
- Picks are made at page level: no opener more than twice, and the posting's exact phrase beats a nicer synonym.

**Extend.** For another template, set `chars_per_line` in the JSON (measure it with `pdftotext` on a built PDF).

## Europass and other templates (`templates/resume/<name>/`)

**Design.** A template folder holds its class, styles and fonts, a fictional `resume.tex` and a `template.json`: `{"engine", "pages" or "max_pages", "runs", "source"}`. `build_resume.py --template <name>` copies the folder beside the source and builds with the declared engine and number of runs. It checks the page goal and names the PDF after the source (`resume-europass.tex` → `resume-europass.pdf`), so two templates live side by side in one application folder.

**Pitfalls.** Europass's "Page 1 / N" footer needs two passes, and it prints the compile date unless `\date{}` is empty. `resume_check.py` parses Deedy macros only, so for another template use `--pdf` for the parse and keyword checks.

**Extend.** Add the folder and its `template.json`, then a build test like `tests/test_resume_tools.py::BuildEuropass`. Teaching the checker the new template's macros means extending `parse_tex`, and the siloed-skills check uses that parser too.

## Siloed skills (`framework/siloed-skills.md`, `tools/divergence.py`)

**Problem.** The candidate wanted a few keyword-filter skills on specific applications while learning them. Refusing outright pushed those edits outside the workspace, where nothing tracked them.

**Design.** It is opt-in in `targets.md` and needs a per-application request in the candidate's words. The skill goes in skills lines only. It is registered before the edit, and the fit score never counts it. `/outcome` marks rows sent, `/interview` puts them first in the risk list, and `/upskill done` plus `divergence.py real` close them on a confirmed fact. `check` enforces the boundary mechanically.

**Extend.** Cover letters and form answers are excluded by rule. If you add a check for them, put it in the tool, not the prose.

## Employer-targeted search (`/scrape employer`, `/scrape referrals`)

**Problem.** A referrer at a company changes the question from "what's new on the boards?" to "what's open there that fits?".

**Design.** Resolve each employer to its own board:
- the ATS registry (`ats-boards-search --employer`);
- else an onboarded career site (`browser-careers-search -s`);
- else offer the `career-site-onboarder` agent, with LinkedIn and an own-domain search meanwhile.

Then screen with no date window and no read cap, and tag entries `targeted`. Referrers' names are never stored.

## Study plan (`/study-plan`)

**Problem.** Weeks of practice chosen by guesswork. The personal plan only became useful once a diagnostic set the pace.

**Design.** A 150-minute diagnostic rates each area Strong, Rusty or Gap, which sets the order and pace of a dated weekly plan. Each week has a test with a pass mark of 70. Each language gets five refresher pages: the language, its frameworks, testing the language, testing the frameworks, and a bug-fix sprint page. Sprint mode starts when an interview is booked. Practice itself stays in `/mock-interview`.

**Decision.** Two failed tests in a row repeat the weak block rather than adding hours.

## Pipeline and hooks (`tools/pipeline.py`, `tools/flow_hook.py`)

**Problem.** The required steps after a resume build (checker, review ledger, screening, best-fit plan) lived in different files, and sessions skipped some of them.

**Design.** One tool holds the step list and reads the files on disk: a report older than the PDF is stale. `run` does the mechanical steps, `next` prints the rest. Hooks in `.claude/settings.json` print `next` after a build and block a stop once while draft steps are open. A step the candidate skips is a line in `flow-waivers.md`, so a skip is a decision, not an accident.

**Decision.** Block a stop only once per open list: a second stop goes through, so the hook can't trap a session.

## Evidence scan and approach graph (`tools/evidence_scan.py`, `tools/approach_graph.py`)

**Problem.** Judging "what's relevant" in one pass hid relevant work: a story that fit a posting on another stack, a skill on file but not on the page.

**Design.** Finding and ranking are separate. An inventory lists every piece of work; the scan reads all of it against a posting or question and reports tiers (direct, provisional, bridge, missing), gates and items left out. The approach graph links outside ideas into those work items with typed edges, so interview prep can follow them (`framework/brain.md`). Both have checks that run after any fact changes.

**Decision.** Truth flows outward only: nothing linked to a fact becomes one.

## Interview prep suite (`tools/question_feed.py`, `tools/sysdesign.py`, `tools/lesson_deck.py`)

**Problem.** Postings show what employers write down, not what interviews probe; and dense recap pages lost a learner who didn't already know the topic.

**Design.** The feed maps every collected question to a shared topic taxonomy and ranks topics by demand x gap. The system design coach and the lesson decks sit on the same taxonomy and ratings. The study material ships in `study/` as general knowledge; everything personal (sources, ratings, logs, links to one's own work) lives in `06-interview-prep/`, and a personal copy of a shipped file wins over it.

**Decision.** Teach before testing: lessons explain one idea per screen with one running example before any card.

## Decision log (`framework/decision-log.md`)

It was the cheapest component and the one that saved the most time: a session that starts by reading it doesn't re-run a dead end. Keep rows to one line and free of other people's personal data.

## Checklist for a new component

1. A tool with a docstring (purpose, files, usage, rules), JSON output, `--dir`-style overrides for tests, and unit tests on fictional data.
2. A skill that calls the tool, with `allowed-tools` limited to it.
3. Its personal files listed in the folder's README. Nothing new outside the personal folders holds personal data; run `python tools/privacy_check.py`.
4. A section here, a row in `ARCHITECTURE.md`, a line in `CLAUDE.md` and `docs/USAGE.md`, and a row in the README's "What it does" table if a non-technical reader would use it.
5. A line at the top of the file naming the source if anything was adapted from another project.
