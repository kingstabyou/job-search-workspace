# Using the workspace: every command

The technical reference: what each stage does, its commands and options, what you need installed, and where files live. The plain-language introduction is the [README](../README.md); how the pieces fit together is [`ARCHITECTURE.md`](ARCHITECTURE.md); changing the system is [`CUSTOMIZING.md`](CUSTOMIZING.md) and [`BUILDING.md`](BUILDING.md).

## Why a knowledge base first

Most AI resume tools start from a job description and work backwards, which is how inflated claims get onto resumes and then fall apart in interviews. This starts from you:

- **One knowledge base per role:** what the product did, the systems, the scale, each project with your actual scope, and what's still unknown.
- **A fact ledger:** every claimable fact is `open`, `provisional`, `confirmed` or `superseded`, with the original wording, the current wording and your own words confirming it. Only confirmed facts go on applications; open ones become an honest "can't claim" list.
- **Practice that checks your answers against the ledger,** so an interviewer's follow-up never catches a claim you can't back.

## Stages

| Stage | Command | Status |
| --- | --- | --- |
| Knowledge base, fact ledger, skills, targets, STAR stories | `/onboard` | built |
| Mock interviews: behavioural, resume drill, technical, coding, bug-fix repo, system design, full loop | `/onboard` Phase 7, `/mock-interview` | built |
| Market setup: the biggest job boards (and how each can be reached legally), employers, work-permit routes and sponsor lists, norms, and a search plan per target country | `/market-setup` | built |
| Job search: the plan's boards (LinkedIn, Indeed/Glassdoor, freehire, employers' own ATS boards and custom career sites in headless Chrome), dedup across runs, three-stage screening, work-authorization / language / deal-breaker gates on quoted posting text | `/scrape` | built |
| New job-board CLIs and career sites: investigate, scaffold to the portal contract, live-test, register in the search plan | `/add-portal`, `career-site-onboarder` agent | built |
| Ranking new postings into a shortlist against the fit framework | `/rank` | built |
| One application: fit analysis with a binding Cannot claim list, one-page resume from confirmed facts, build, resume checker loop, hiring-manager review with a grounding audit, cover letter and form answers, best-fit plan, review ledger, tracker | `/apply` | built |
| Outcomes: sent, stages, offers, rejections; archive of what was sent; ledger `Used in`; follow-ups and stale sweep; calibration | `/outcome` | built |
| Interview prep packs per stage, from what was sent and earlier feedback; practice via `/mock-interview loop` | `/interview` | built |
| Gap tracker fed by every posting reviewed; heatmap and learning plan with searched resources; technology keyword shares; one personal project whose milestones close the most-asked gaps; closing a gap only through a confirmed fact | `/upskill` | built |
| Job-description harvest: every posting in a window, fetched and extracted, feeding keyword shares and the checker's market table | `/harvest` | built |
| Screening simulation: recruiter keyword search and AI qualification grading on the harvested postings | `/screen-sim` | built |
| Resume review against checkers and outside reviews; bullet bank of scored true wordings | `/resume-review` | built |
| Interview study plan: diagnostic, dated weekly plan, refresher pages per language, weekly tests, sprint mode | `/study-plan` | built |
| Employer-targeted search for referrals and watched employers | `/scrape employer`, `/scrape referrals` | built |
| Europass CV (one to two pages, LuaLaTeX) | `build_resume.py --template europass` | built |
| Opt-in siloed skills: per-application skills-line additions at the candidate's request, registered and checked | `framework/siloed-skills.md`, `tools/divergence.py` | built (off by default) |
| Track bases: one starting resume per kind of role, generated from the master | `tools/make_track.py`, `02-resume/tracks.toml` | built |
| Required steps per application and for the master, with hooks that remind a session before it stops | `tools/pipeline.py`, `tools/flow_hook.py`, `framework/system-flow.md` | built |
| Evidence scan: the whole inventory of your work against a posting or question; every divergence reported | `tools/evidence_scan.py`, `framework/evidence-scan.md` | built |
| Approach graph: talks, papers and other people's designs linked to your work for trade-offs, hindsight and drills | `brain` skill, `tools/approach_graph.py` | built |
| Interview question feed: what interviews ask, ranked by demand x your gap | `interview-feed` skill, `tools/question_feed.py` | built |
| System design coach: cards with answer keys, spaced review, timed cases, study page | `system-design` skill, `tools/sysdesign.py`, `study/system-design/` | built |
| Lesson decks (12 pure-Python zero-Node decks), 152 practice Qs, 5 Sev-1 War Rooms, SM-2 Active Dojo & Submitted-PDF Consistency Brief | `tools/lesson_deck.py`, `tools/dojo.py`, `tools/study_hub.py`, `tools/prep_brief.py` | built |
| Five ATS-native templates (`deedy`, `harvard-serif`, `executive-slate`, `jake-classic`, `europass`), native `.docx` export, 1-page cover letter compiler & optional TOML compiler | `tools/docx_export.py`, `tools/cover_letter.py`, `tools/compile_toml.py` | built |
| Opt-in Positioning Lanes (Lane 2A `positioning-lab` & Lane 2B `sandbox-architect`) with Retro-Architecture playbooks & Defense Packets | `framework/three-lanes.md`, `tools/retro_engine.py` | built (opt-in) |
| Workday `sections[]` form answers, `owner="user"` legal lock, Lane 2B certified guard & PyMuPDF PDF metadata hygiene audit | `tools/workday_answers.py` | built |
| Generic multi-country sponsorship intelligence (`permit_gate`, bare-eligibility trap, 30-day cached company research) | `tools/sponsorship.py` | built |
| Zero-server 6-tab offline Command Center Dashboard, self-verifying System Atlas, Portfolio Git telemetry & optional Dual-Agent Sync Bridge | `tools/dashboard.py`, `tools/atlas.py`, `tools/sync_bridge.py`, `tools/workspace.py` | built |

## Quick start

Requires **[Claude Code](https://claude.com/claude-code)** or **[Gemini CLI / Antigravity](../GEMINI.md)** and **Python 3.11+** (zero Node.js required for lesson decks or PDF OpenResume parsing!). Install `pip install pymupdf` (and optionally `python-docx` for `.docx` export). The optional search stage uses [Bun](https://bun.sh); Indeed/Glassdoor search needs python-jobspy in its own virtual environment (see `.agents/skills/jobspy-search/SKILL.md`), and custom career sites need Chrome or Edge installed (`cd .agents/skills/browser-careers-search/cli && bun install`). The application stage builds PDF resumes with XeLaTeX ([MiKTeX](https://miktex.org), [TeX Live](https://tug.org/texlive/) or MacTeX). Run `python tools/workspace.py doctor` to verify your setup.

```bash
git clone <this repo> job-search-workspace
cd job-search-workspace
python tools/workspace.py doctor
python tools/workspace.py init-privacy --terms "Your Name,Your Employer,Your City"
claude   # or open in Gemini CLI / Antigravity (reads GEMINI.md)
```

Then inside Claude Code:

```
/onboard
```

Optionally drop your resume, LinkedIn export or reviews into `00-inbox/` first; `/onboard` drafts from them and asks you to confirm each claim. Onboarding takes several sessions; run `/onboard` again to continue where you left off, or `/onboard status` to see progress.

Once your targets are recorded (onboarding Phase 5), research each target country:

```
/market-setup                   # every country in your targets, one at a time
/market-setup germany           # one country
/market-setup refresh de        # re-check rows older than 90 days
/market-setup status
```

It writes `07-markets/<cc>/market.md` (boards, ATS platforms, work authorization, norms, all sourced and dated), `employers.md` and `employers.json` (seed employers with their job-board ids and sponsorship evidence), and `search-plan.md` (queries in English and the local language, cities, the exact calls per board, gates, and a checklist of scrapers to build). It only reads public pages: robots.txt and terms of use decide whether a board is searched by a tool, through web search, or by hand.

Then run the plan:

```
/scrape                         # every country with a search plan
/scrape gb broad                # one country, all query categories
/scrape health                  # probe each portal CLI, search nothing
/scrape status
```

Each run searches the plan's boards (Haiku agents run the CLIs), drops everything seen before, screens titles by script, triages the rest by title, reads the most promising in full, and applies the gates to the posting's own words (a "no sponsorship" or "fluent German required" line is quoted, never inferred). Results and their reasons go to `08-search/seen_jobs.json`; the run report to `08-search/runs/`.

The search CLIs:

| CLI | Searches |
| --- | --- |
| `linkedin-search` | LinkedIn's public job listings, any location |
| `jobspy-search` | Indeed and Glassdoor in any country python-jobspy supports |
| `freehire-search` | The freehire.me aggregator |
| `ats-boards-search` | Employers' own boards on Greenhouse, Lever, Ashby, SmartRecruiters, Workday, Oracle Recruiting Cloud and Njoyn, from `07-markets/<cc>/employers.json` |
| `browser-careers-search` | Employers' custom career sites (SuccessFactors, Avature, Dayforce, own sites, ...) in headless Chrome, from `07-markets/<cc>/sites.json`; also reads any posting page, including JavaScript-heavy ones |

It stops at bot-protection pages and robots.txt disallows and never works around them; a blocked site falls back to another legal route (an ATS feed, LinkedIn or Indeed, or you opening the page).

Adding coverage:

```
/add-portal                     # build a CLI for a board in a search plan's Build-out list
/add-portal https://www.example-board.com --country gb
/add-portal --list
```

For an employer's own career site, ask Claude to onboard it: the `career-site-onboarder` agent captures the page, finds where the job list lives, drafts and test-searches a config from a scratch file, and reports every attempt; Claude re-tests it and saves it to `sites.json`.

Then rank what was found:

```
/rank                           # score up to 10 new postings into a shortlist
/rank backend --limit 20
/rank --triaged --fit high      # include postings /scrape only rated by title
/rank --all                     # re-rank after your skills or targets change
```

Each posting is scored on technical skills, experience, behavioural fit and career alignment (30/25/15/30) against your own files, with the gates as vetoes, deadline urgency and staleness flags (`framework/fit-framework.md`). These are triage scores; the application stage re-evaluates in depth.

Then apply:

```
/apply master                   # build and check your master resume first (02-resume/)
/apply https://jobs.example.com/123
/apply <key from /rank>
/apply status                   # drafted and open applications, deadlines
```

For one posting it archives the posting, writes `fit-analysis.md` (gates, requirements with evidence, scores, verified company research, and a **Cannot claim** list of every requirement your facts don't support, quoted verbatim), tailors a one-page resume from confirmed facts only, builds it (`tools/build_resume.py`, Modern Deedy template), runs `tools/resume_check.py` (ATS parse, impact, brevity, style, sections, posting keywords) and fixes every finding your facts support, gets a hiring-manager review with a grounding audit, drafts a cover letter and form answers if wanted, and writes `best-fit-plan.md`: what to ask before sending, every gap with how to close it honestly, the one project that closes the most, interview prep. Keyword gaps never go on the resume. Every review decision goes in your `resume-review-ledger.md`, and its rules carry into the next application.

After sending and as things happen:

```
/outcome acme applied           # records the date, archives what was sent, marks the facts used
/outcome acme interview
/outcome followup               # drafts for applications quiet 10+ days (you send them)
/outcome stale                  # close applications quiet 60+ days, after you confirm
/interview acme technical       # a prep pack for that round, then /mock-interview loop acme
```

The tracker (`03-applications/tracker.csv`) is written only through `tools/tracker.py`.

Every posting `/rank` and `/apply` read leaves its gaps (requirements your facts can't support, quoted) in the gap tracker (`05-upskilling/`, written only through `tools/gaps.py`). Plan from it:

```
/upskill                        # heatmap across everything reviewed, learning plan, study order
/upskill https://jobs.example.com/123   # one posting
/upskill keywords               # each technology's share of your saved postings: claimable or not
/upskill project                # one personal project whose milestones close the most-asked gaps
/upskill done G-04              # you did the work: record it as a fact, close the gap
```

A gap closes only when the work is recorded as a confirmed fact in your ledger; until then it stays off your resume, and `tools/gaps.py close` refuses anything else.

Where an application or the master stands, and what's left:

```
python tools/pipeline.py status acme_developer   # every step: done, missing, stale, waived
python tools/pipeline.py run acme_developer      # build, checker, cover-letter wording, recruiter search
python tools/pipeline.py next acme_developer     # only what's left
python tools/pipeline.py run master              # the master and every track
```

A step you choose to skip goes in the application's `flow-waivers.md` (`- screen-grade: reason (you, date)`).

Track bases (start from `templates/tracks.example.toml`, saved as `02-resume/tracks.toml`):

```
python tools/make_track.py --pick "Senior AI Engineer" --location "Berlin"   # which base a posting starts from
python tools/make_track.py --all --build                                    # regenerate and build every track
```

Your work as a graph (start from the examples in `templates/`):

```
python tools/evidence_scan.py scan acme_developer   # every item of your work against the posting
python tools/evidence_scan.py ask "Tell me about a time you fixed a production issue"
python tools/approach_graph.py show NW-TRACKING     # outside ideas linked to one work item, with drills
```

These skills start on their own when you ask in plain words:

| You say | What runs |
| --- | --- |
| "I watched this talk on outbox patterns", "why didn't I use Kafka?", "what would I do differently?" | `brain` |
| "here are questions from my friend's interview", "what should I prepare?", "drill me", "I was asked about X today" | `interview-feed` |
| "quiz me on caching", "mock design round", "explain consistent hashing", "cheat sheet for Kafka" | `system-design` |
| "teach me React from the start", "run my low-level design mock" | lesson decks, `study/` mock keys |

When the mock bank is built:

```
/mock-interview                 # suggests what to practise
/mock-interview behavioural
/mock-interview resume          # interviewer drills into your resume claims
/mock-interview technical java
/mock-interview coding
/mock-interview bugfix          # generates a repo with planted bugs and a 60-minute task
/mock-interview design
/mock-interview loop <company>  # a full loop for one posting
/mock-interview review          # questions due for another try
```

## The onboarding flow

| Phase | You do | It writes |
| --- | --- | --- |
| 1 Sources (optional) | Drop or paste your resume and other documents | Draft roles and claims, all `provisional` |
| 2 Identity | Contact, work authorization per country, languages, education, role list | `profile.md` |
| 3 Role deep dives | Answer 3-5 questions at a time about each role: context, systems, scale, projects, incidents, ways of working, people | `knowledge-base/<role>.md`, `fact-ledger.md`, confirmed resume bullets |
| 4 Skills | Grade each skill and say whether you could defend it for two minutes | `skills.md` |
| 5 Targets | Countries, cities, roles, sectors, deal-breakers | `targets.md` |
| 6 Stories | Recall the moments behind each behavioural theme | `star-stories.md` |
| 7 Mock bank | Pick the interview types | `06-interview-prep/mocks/` |

## Your data stays yours

Everything personal is written to `00-inbox/`, `01-career-facts/`, `02-resume/`, `03-applications/`, `04-playbooks/`, `05-upskilling/`, `06-interview-prep/`, `07-markets/`, `08-search/` and `09-dashboard/`, which are git-ignored except for their READMEs. Before every commit, `tools/privacy_check.py` blocks:

- any file inside those folders, even if force-added
- any email address that isn't a placeholder
- any term you list in `.privacy-terms` (git-ignored): your name, employers, city, internal system names

```bash
python tools/privacy_check.py            # check the whole repo (tracked and new files)
python tools/privacy_check.py --staged   # what the hook runs
```

If you use this for your own search, keep your copy private or rely on the ignore rules and the hook; don't commit personal folders to a public fork.

## Layout

```
.claude/skills/onboard/         /onboard: SKILL.md, question-bank.md, templates/
.claude/skills/mock-interview/  /mock-interview: SKILL.md, formats.md (types, rubrics, design rules)
.claude/skills/market-setup/    /market-setup: SKILL.md, research-guide.md, templates/
.claude/skills/scrape/          /scrape: run the search plan, screen, gate, store
.claude/skills/rank/            /rank: score new postings into a shortlist
.claude/skills/add-portal/      /add-portal: build and register a job-board CLI
.claude/skills/apply/           /apply: SKILL.md, templates/ (fit analysis, best-fit plan, review ledger)
.claude/skills/outcome/         /outcome: record results, archive what was sent, follow-ups
.claude/skills/interview/       /interview: prep pack for one interview stage
.claude/skills/upskill/         /upskill: SKILL.md, templates/ (report, keywords, project plan, sources)
.claude/skills/harvest/         /harvest: build the job-description repository
.claude/skills/screen-sim/      /screen-sim: recruiter search and AI grading simulation
.claude/skills/resume-review/   /resume-review: score, record reviews, fix with true words; bullet bank
.claude/skills/study-plan/      /study-plan: diagnostic, weekly plan, refreshers, progress
.claude/agents/                 posting-screener, career-site-onboarder, careers-recon, jd-worker, resume-grader
.agents/skills/<portal>/        portal CLIs: SKILL.md, url-reference.md, cli/ (Bun)
framework/                      fit framework, resume rules, resume checker, siloed skills, gap logging, web research, decision log, system flow, evidence scan, brain, interview feed
templates/resume/deedy/         one-page resume template (fictional sample, fonts, licences)
templates/resume/europass/      Europass CV template (fictional sample; CTAN europasscv class)
tools/tracker.py                the application tracker, written only through it
tools/gaps.py                   the gap tracker, written only through it
tools/divergence.py             the opt-in siloed-skills register and its boundary check
tools/harvest.py                the harvest manifest, fetches and discovery
tools/screen_sim.py             recruiter-search and AI-grading simulation
tools/bullet_bank.py            scored, gated alternative bullet wordings
tools/build_resume.py           LaTeX build (engine, runs and page goal per template)
tools/resume_check.py           resume checker (parse, impact, brevity, style, keywords)
tools/pdfjs/                    pdf.js text grouped the way OpenResume's parser reads a PDF (for the checker)
tools/keyword_share.py          technology shares across saved postings vs. your skills
tools/rank_state.py             /rank's state helper (and the ranked gaps for /upskill)
tools/job_key.py                dedup key for a posting
tools/robots_check.py           robots.txt check before fetching
tools/privacy_check.py          personal-data guard
tools/wording_check.py          machine-sounding wording in bullets, letters and answers
tools/make_track.py             track bases from the master and tracks.toml
tools/pipeline.py               required steps per application and for the master
tools/flow_hook.py              hooks: remind a session of open steps (.claude/settings.json)
tools/evidence_scan.py          the whole evidence inventory against a posting or question
tools/approach_graph.py         outside ideas linked to your work
tools/question_feed.py          interview question feed: demand x gap
tools/sysdesign.py              system design coach
tools/lesson_deck.py            builds lesson decks
.claude/skills/brain/           the approach graph, run on intent
.claude/skills/interview-feed/  the question feed, run on intent
.claude/skills/system-design/   the system design coach, run on intent
study/                          shared study material: topic taxonomy, system design bank, lesson decks, mock keys
templates/*.example.*           fictional starting files: tracks, evidence inventory, tech bridges, approach graph, questions, design review ledger
hooks/pre-commit                runs the guard
tests/                          unit tests for the tools (python -m unittest discover -s tests -t .)
AGENTS.md                       instructions for any AI agent asked to change the system
docs/USAGE.md                   this file
docs/ARCHITECTURE.md            how the whole system fits together
docs/BUILDING.md                how each part was built, and how to extend it
docs/CUSTOMIZING.md             recipes for common changes
decision-log.md                 decisions and dead ends between sessions (personal, git-ignored)
00-inbox/                       your source documents (personal)
01-career-facts/                knowledge base, ledger, profile, skills, targets (personal)
02-resume/                      master resume (personal)
03-applications/                tracker, review ledger, one folder per application (personal)
04-playbooks/                   opt-in Retro-Architecture playbooks, manifests & domain scenarios (personal)
05-upskilling/                  gap tracker, keywords, project plan, reports, sources (personal)
06-interview-prep/              stories, mock bank, answer keys, log, approach graph, question feed, coach log (personal)
07-markets/<cc>/                market research, employers, sponsor lists, search plan per country (personal)
08-search/                      seen postings, saved texts, run reports (personal)
09-dashboard/                   offline 6-tab HTML dashboard, SQLite Dojo DB, sync inbox, portfolio telemetry (personal)
```
