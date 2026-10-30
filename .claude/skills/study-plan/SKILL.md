---
name: study-plan
description: >
  /study-plan - Build and run a dated interview-study plan: a diagnostic that rates each area
  Strong / Rusty / Gap, a week-by-week schedule paced from it, refresher pages per language
  (language, frameworks, testing the language, testing the frameworks, a bug-fix drill page),
  weekly tests, sprint mode when an interview is booked, and a progress log. Practice runs
  through /mock-interview. Triggers on: /study-plan, study plan, interview prep plan, brush up
  on <language>, diagnostic test, weekly test, I have an interview in N weeks.
argument-hint: "[new [<weeks>] | diagnostic | week <N> | test <N> | refresh <language> | sprint <company> | status]"
allowed-tools: Read, Write, Edit, Glob, Grep, Bash(python tools/tracker.py list *), Bash(python3 tools/tracker.py list *), Bash(python tools/gaps.py list *), Bash(python3 tools/gaps.py list *), WebSearch, WebFetch, AskUserQuestion
---

# /study-plan - A paced interview-study plan with a diagnostic first

`/mock-interview` practises; `/study-plan` decides **what to practise, in what order, by when**, and keeps the record. A plan built from a guess about where the candidate is rusty wastes the first weeks, so every plan starts with a diagnostic. How it was built and why: `docs/BUILDING.md` § Study plan.

## Files (personal, `06-interview-prep/study/`)

| File | Holds |
| --- | --- |
| `plan.md` | The weeks: dates, focus areas, daily blocks, the weekly test day, the pass mark |
| `diagnostic.md` | The diagnostic's parts, scores, Strong / Rusty / Gap per area, and how each rating set the pace |
| `progress.md` | Daily ticks and confidence, weekly test scores, the review queue, the interview history |
| `<language>/recap.md`, `frameworks.md`, `testing.md`, `framework-testing.md`, `sprint.md` | The refresher pages, one folder per language the candidate interviews in |
| `cheatsheets/<topic>.md` | One-page summaries for the night before |

Mock repos come from `/mock-interview bugfix` (`06-interview-prep/mocks/repos/`); attempts go to `06-interview-prep/mock-log.md`. This skill links to them; it doesn't duplicate them.

## Inputs (read once)

- `01-career-facts/targets.md` (titles, level, sectors), `skills.md` (languages and frameworks, with their levels), `profile.md` (when they're available: the plan ends before the first likely interview or start date).
- Upcoming stages: `python tools/tracker.py list --open` (rows in `interview` set sprint dates).
- What postings ask: `python tools/gaps.py list --status open` and, if present, `05-upskilling/tech-keywords.md`. The plan rehearses what the target postings test, weighted by how many ask.
- `06-interview-prep/mock-log.md` (weak spots, the review queue) and `star-stories.md`.
- `decision-log.md`, for pacing decisions already made.

## `/study-plan new [<weeks>]`

1. **Ask four things in one batch:** weeks available (default 8) and the start date, hours per weekday and per weekend day, the interview formats they expect (coding, bug-fix repo, AI-assisted, system design, behavioural, domain), and the languages they'll interview in (default: the top two in `skills.md`).
2. **Draft `plan.md`:** week 0 is the diagnostic; weeks 1..N each have a refresh topic, coding patterns, a design or story block, and one test day. Order weeks so the most-asked gaps and formats come first. Leave the pace (problems per day, which weeks repeat) as "set by the diagnostic".
3. **Refresher pages:** for each language, write the five pages (§ Refresher pages) or schedule them into the weeks they're needed (writing all of them up front is the slow path; ask).
4. **Run the diagnostic** now or on the start date (`/study-plan diagnostic`).

## `/study-plan diagnostic` (about 150 minutes)

Run it live, one part at a time, as an interviewer would, in the candidate's main language. Never reuse a problem from the plan, the sprint pages or a well-known list the candidate will practise from. Scale parts to the formats they expect; drop parts that don't apply and rescale.

| Part | Points | Time | Content |
| --- | --- | --- | --- |
| 1 Coding | 25 | 45 min | One Easy (15 min) and one Medium (25 min). Score: clarify, approach and Big-O, correct code, edge cases and dry run, communication |
| 2 Bug fix | 10 | 15 min | Two broken snippets, no AI: one data-structure or equality bug, one concurrency or resource bug. Root cause, impact, fix |
| 3 Core language | 15 | 15 min | Ten rapid-fire questions: collections, equality, strings, errors, generics or types, recent language versions, memory, concurrency |
| 4 Frameworks | 10 | 10 min | Six questions on the main framework and messaging or data layer they've used (from `skills.md`) |
| 5 Data | 10 | 15 min | A two-table schema: a join with grouping and a window-function query; one indexing or isolation question |
| 6 System design | 15 | 20 min | One mini design from their domain: requirements, API, high-level design, one deep dive |
| 7 Behavioural | 15 | 15 min | "Tell me about yourself" and one STAR question; every claim checked against the ledger, open facts flagged |

Rate each area **Strong** (80%+), **Rusty** (50-79%) or **Gap** (under 50%). Map ratings to the plan: coding sets problems per day and the first weeks' pace; bug fix sets the sprint drills; each Rusty or Gap area gets its refresh week moved earlier and its weekly test weighted up. Write `diagnostic.md` and update `plan.md`. Facts surfaced in part 7 go through the ledger workflow in the same turn.

## `/study-plan week <N>` and daily use

Show the week: each day's blocks, the pages to read, the problems (named, from sources the candidate can open legally), the recall questions, the story or design block. Ticks and a 1-5 confidence go in `progress.md`. A clean solve slower than 15 / 25 / 40 minutes (Easy / Medium / Hard), a hint or a miss goes to the review queue, due in 2 days, then 7 after the first clean redo; two clean redos clear it.

## `/study-plan test <N>` (weekly test, about 60 minutes, pass mark 70)

1. Read `progress.md` for week N: misses, slow solves, low-confidence days, unticked recall questions.
2. **Coding (40):** one unseen Medium from week N's patterns, interviewed live (clarify 5, approach and Big-O 10, correct code 15, edge cases and dry run 5, communication 5).
3. **Concepts (30):** ten rapid-fire questions on week N's refresh topic, weighted to the unticked recall questions; 3 each, half for partly right.
4. **Design or story (30):** alternate weeks. A story must trace to the knowledge base; flag any claim that doesn't.
5. Score, weakest part, one concrete fix. Two fails in a row on the same part: repeat that week's weak block rather than add hours.

## Refresher pages (`refresh <language>`)

Five Markdown pages per language, each one sitting:
1. **Language recap:** what interviewers probe at the candidate's level, recent version changes, the classic traps, each with a short code example and a recall question.
2. **Frameworks recap:** the frameworks in their `skills.md` and in the target postings (most-asked first); for a language without frameworks in scope (e.g. SQL), the dialect and tooling they'll meet.
3. **Testing the language:** the standard test library, assertions, mocking, property tests.
4. **Testing the frameworks:** slice and integration tests, test containers, HTTP mocking, what a reviewer expects in a PR.
5. **Bug-fix sprint:** a bug guide by family (the `/mock-interview` bug-fix families) and 12 short broken snippets, answers folded below each.

Every API and behaviour stated is checked against the official documentation in this session (`framework/web-research.md`), with its link. Never copy a paid course's material; link it with its cost. A skill the candidate has never used is learning, not refreshing: say so and point at `/upskill`.

## `/study-plan sprint <company>` (an interview is booked)

From `tracker.py` and the application folder: days left, the stage's format, the posting's stack. Compress the plan into those days: the posting's top skills and the diagnostic's weakest areas first, one `/mock-interview loop <company>` and one `/mock-interview bugfix` if the format has a repo round, `/interview <company>` for the prep pack, rest the day before. The full plan resumes after.

## `/study-plan status`

Week, ticks, confidence trend, test scores against the pass mark, the review queue due today, and the next interview.

## Rules

1. **Facts stay facts.** Stories and "tell me about yourself" answers come from the ledger; new details the candidate recalls go through the ledger workflow first.
2. **Study closes nothing.** A refresher or a mock is practice. A gap closes only through real work recorded as a confirmed fact (`/upskill done`).
3. **Legal sources only.** Problem lists, docs and courses the candidate can open legally; no paywall bypass; paid options named with their cost.
4. **Pace from evidence.** The diagnostic and the weekly tests set the pace; more hours is never the first fix.
5. **Record pacing decisions** in `decision-log.md` (`framework/decision-log.md`).
