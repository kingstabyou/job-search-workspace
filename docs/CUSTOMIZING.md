# Customizing the workspace

Recipes for the changes people ask for most. Each one says what to ask your AI agent, which files change, and how to check the result. Agents: read [`AGENTS.md`](../AGENTS.md) first. It has the rules a change must never break and the steps every change follows.

Two kinds of change:
- **Just for you** (your page count, your countries, your threshold). These go in your personal files and never touch the shared system. They're the right choice for almost everything below.
- **For everyone using your copy** (a new command, a new scoring rule). These change the tracked files. Do them on your own copy (a fork) and test them.

## Your resume

| You want | Ask | Changes |
| --- | --- | --- |
| A different section order | "Put Education before Skills on my resumes." | `01-career-facts/targets.md` § Resume preferences, Section order |
| British or American spelling | "Use British spelling." | `targets.md` § Resume preferences, Spelling. `/apply` writes in that spelling. The checker points out British spellings as a low-priority note, so ignore that note when British is your choice |
| Two pages | "My resumes can be two pages." | Add a rule to `03-applications/resume-review-ledger.md` § Rules (it overrides `framework/resume-rules.md`), and set `"max_pages": 2` in place of `"pages": 1` in `templates/resume/<name>/template.json`. The second is a shared file: on a shared copy, make a new template folder instead (next row) |
| A different design | "Use the Europass template for my German applications." or "Add a new resume template from this .tex file." | Existing: `targets.md` § Resume preferences, Template. New: a folder `templates/resume/<name>/` with the class, a fictional sample `resume.tex`, a `TEMPLATE.md` and `template.json` (`{"engine", "pages" or "max_pages", "runs", "source"}`), plus a build test (`tests/test_resume_tools.py::BuildEuropass` is the model). See `docs/BUILDING.md` § Europass and other templates |
| A writing rule from a review | "Never start a bullet with 'Responsible for'." | `03-applications/resume-review-ledger.md` § Rules. `/apply` reads it every time |
| A rule for everyone | "Add a checker rule that flags passive voice." | `tools/resume_check.py` (its word lists and checks), `framework/resume-checker.md` (what each check means), a test in `tests/test_resume_tools.py` |

Check: `/apply master` builds your master resume with the change; read the PDF and the checker report.

## Where and what you search

| You want | Ask | Changes |
| --- | --- | --- |
| Another country | "Add Australia to my targets and set up its market." | `targets.md` § Where, then `/market-setup au` writes `07-markets/au/` (job boards, employers, permit rules, search plan) |
| Different job titles or cities | "Also search for platform engineer roles in Leeds." | `targets.md` § What, then `07-markets/<cc>/search-plan.md` (`/market-setup refresh <cc>` redoes it) |
| A job board that isn't covered | "Add a search for seek.com.au." | `/add-portal https://www.seek.com.au --country au`. It builds a CLI in `.agents/skills/<portal>-search/`, tests it live and adds it to the search plan. It stops if the site's rules don't allow automated reading |
| One employer's own career site | "Add Contoso's careers page." | The `career-site-onboarder` agent drafts the entry; it goes in `07-markets/<cc>/sites.json` (personal), or `employers.json` if the employer uses Greenhouse, Lever, Workday or another supported system |
| Jobs at specific employers | "What's open at Northwind and Contoso?" | `/scrape employer Northwind,Contoso`. Keep a standing list in `targets.md`, Referrals and employers to watch, and run `/scrape referrals` |
| A new deal-breaker | "Skip anything that needs a security clearance." | `targets.md` § Deal-breakers. The gates in `framework/fit-framework.md` apply it to the posting's own words |

Check: `/scrape status` and the latest report in `08-search/runs/`.

## Which jobs make the short list

| You want | Ask | Changes |
| --- | --- | --- |
| A higher or lower bar | "Only show me jobs scoring 70 or more." | `targets.md` § Must-haves. `/rank` and `/apply` use your threshold instead of 60 |
| Different weights (skills vs experience vs fit vs direction) | "Weigh career direction less." | `framework/fit-framework.md` § Weighting **and** `WEIGHTS` / `BANDS` in `tools/rank_state.py`, together, plus `tests/test_rank_state.py`. This is a shared change |

Check: `/rank --all` re-scores everything, and the order should move the way you expect.

## Interviews and learning

| You want | Ask | Changes |
| --- | --- | --- |
| Another kind of mock interview | "Add a case-study interview format." | `.claude/skills/mock-interview/formats.md` (a new section with its rubric), and the type list in `.claude/skills/mock-interview/SKILL.md` |
| A different study pace | "I only have 5 hours a week." | `/study-plan new` asks; the plan lives in `06-interview-prep/study/plan.md` |
| Skills you're learning, listed on one application | "Turn on siloed skills." | `targets.md` § Resume preferences, Siloed skills: `on`. Read `framework/siloed-skills.md` first: it's opt-in, skills lines only, and every use is recorded |

## A new command

Ask: *"Add a command that drafts a LinkedIn About section from my confirmed facts."*

The agent follows the checklist at the end of `docs/BUILDING.md`:
1. **Write the command.** A folder `.claude/skills/<name>/` with `SKILL.md`. Its frontmatter has the name, a description of when to use it, an `argument-hint`, and `allowed-tools` limited to what it needs. The body says what to read, the steps, what to write, and the rules. Copy the shape of a nearby command, such as `.claude/skills/interview/SKILL.md`.
2. **Put countable work in a tool.** Anything that counts, matches, gates or writes a tracker goes in `tools/<name>.py`, with tests on fictional data.
3. **Say where its files live.** It writes only in the personal folders, and that folder's README lists the new files.
4. **Tell people it exists.** Add a line to `CLAUDE.md` § Commands, `docs/USAGE.md`, `docs/ARCHITECTURE.md` and, if it matters to non-technical readers, the README's table.
5. **Check it:** run the tests and `python tools/privacy_check.py`, then try the command once.

## Removing what you don't use

You don't have to remove anything: a command you never run costs nothing. To remove one from your copy for clarity, delete its `.claude/skills/<name>/` folder, then remove its mentions. To find them, ask your agent to "find every mention of /<name>". If it had a tool, delete the tool and its tests too.

## Using another AI tool

The commands are Markdown files, so other agents can follow them. Tell yours: *"Read AGENTS.md, then follow `.claude/skills/apply/SKILL.md` for this job ad."* Claude Code is the tested path. Other tools may not have its worker agents or its per-command tool limits, so expect to supervise more.
