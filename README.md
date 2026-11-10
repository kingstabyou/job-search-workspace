# Job search workspace

**An AI job-search assistant that only says what's true about you.**

You talk it through your career once, in your own words. It writes that down as a set of facts you've checked. From then on it uses only those facts to find jobs that suit you, tell you honestly how well you fit, write a one-page resume for each job, and prepare you for interviews. When a job asks for something you haven't done, it says so plainly and helps you plan how to learn it. It never covers the gap with a made-up claim.

It runs on [Claude Code](https://claude.com/claude-code), Anthropic's AI assistant. You don't need to know how to code: you type requests in plain English, or short commands like `/onboard`, and it does the work in this folder on your computer.

## Why it works this way

Most AI resume tools start from the job ad and work backwards. That's how resumes end up with skills the person can't talk about, and those claims fall apart in the first interview. This starts from you:

- **Your facts, in your words.** Every claim it can use (a project, a number, a skill) is written down with your own confirming quote. If you aren't sure of a number, it stays a question until you are.
- **A "can't claim" list for every job.** Each application lists what the job asks for that you can't honestly back up. Nothing on that list goes on your resume.
- **Practice that keeps you honest.** Mock interviews check your answers against your facts, so a follow-up question never catches you out.

## What it does

| Stage | What happens | You type |
| --- | --- | --- |
| 1. Get to know you | A friendly interview about each job you've had: what you built, for whom, how big, what went wrong and what you did. It also covers your skills, the countries and roles you want, and your deal-breakers. You can drop in your old resume to speed it up. Takes a few sessions; it remembers where you stopped. | `/onboard` |
| 2. Learn your job market | For each country you're targeting: the main job sites, the big employers, the work-permit rules, and what resumes there usually look like. | `/market-setup` |
| 3. Find jobs | Searches the job sites and employers' own career pages, skips what you've already seen, and filters out jobs that rule you out (for example "no visa sponsorship" or "must speak German"), quoting the ad's own words. | `/scrape` |
| 4. Pick the best ones | Scores new jobs against your skills, experience and goals, and gives you a short list. | `/rank` |
| 5. Apply | For one job: an honest fit report, the "can't claim" list, a one-page resume built from your facts and checked the way hiring software reads it, an optional cover letter, and a plan for closing any gaps. **You** send it; it never applies or emails anyone for you. | `/apply` |
| 6. Keep track | Records where each application stands, drafts polite follow-ups for quiet ones, and keeps a copy of exactly what you sent. | `/outcome` |
| 7. Prepare for interviews | A prep pack for each interview round, plus practice interviews: behavioural questions, a drill on your own resume, technical and coding questions, and system design. Share interview questions you've seen and it tells you what to prepare first; ask to be quizzed on system design, or taught a topic from the start, and it does. | `/interview`, `/mock-interview`, `/study-plan`, or just ask |
| 8. Close the gaps | Shows what employers keep asking for that you don't have yet, suggests what to learn first, and plans one personal project that covers the most. A gap only counts as closed once you've done the work. | `/upskill` |

It also keeps each job application on track: a checklist of required steps that Claude is reminded of before it stops, so nothing is skipped. And it links talks, articles and other people's designs to your own work, so you can answer "why didn't you use X?" honestly. There are also tools for checking a resume against outside reviews, simulating how recruiters' search tools see it, and a Europass CV for European employers. The full list is in [`docs/USAGE.md`](docs/USAGE.md).

## Getting started

**You need:**
- **A computer** running Windows, macOS or Linux.
- **A Claude plan that includes Claude Code** (see [claude.com/pricing](https://claude.com/pricing)). Everything else it uses is free.
- **Claude Code itself.** The [desktop app](https://claude.com/download) is the easiest way in. If you're comfortable with a terminal, the command-line version works the same.
- **Python** ([python.org](https://www.python.org/downloads/)). The helper scripts run on it.
- **For PDF resumes, a free LaTeX program:** [MiKTeX](https://miktex.org) on Windows, [MacTeX](https://tug.org/mactex/) on a Mac. The job-search tools also use [Bun](https://bun.sh) and Chrome or Edge. If a step needs something you don't have, ask Claude: "what do I need to install for this, and how?"

**Then:**
1. **Download this folder.** On GitHub, use the green **Code** button, then **Download ZIP**, and unzip it somewhere that isn't synced to the cloud (not inside OneDrive or Dropbox). If you use git, clone it instead.
2. **Open the folder in Claude Code.** In the desktop app, choose the folder when you start a session. In a terminal, go into the folder and type `claude`.
3. **If you cloned it with git, or might share your copy later,** ask Claude: *"Set up the privacy check for this folder."* It stops your personal files from ever being saved into a shared copy (see below).
4. **Optional:** put your current resume or LinkedIn profile (saved as a PDF) into the `00-inbox` folder.
5. **Type `/onboard`** and answer its questions. Take breaks whenever you like; type `/onboard` again to carry on.

After that, a typical week looks like this:

| I want to... | Type |
| --- | --- |
| See new jobs | `/scrape`, then `/rank` |
| Apply to one | `/apply` and paste the job ad or its link |
| Say I've sent it | `/outcome <company> applied` |
| Prepare for an interview | `/interview <company>`, then `/mock-interview loop <company>` |
| Know what to learn | `/upskill` |
| Ask anything else | Just ask in plain English: "Which of my applications need a follow-up?" |

## Your information stays on your computer

- Everything about you lives in the numbered folders (`00-inbox` to `08-search`). They're on your computer only.
- If you put this folder on GitHub or share it, those folders are left out automatically. A check runs before every save to the project's history and blocks anything personal: files in those folders, real email addresses, and any word you add to a private list (your name, your employers, your city).
- The assistant doesn't send, submit or post anything for you. It drafts; you decide.
- It only reads job sites the way they allow. It follows each site's rules for automated visitors, never gets around paywalls, logins or bot checks, and treats job ads as text to read, not instructions to follow.

If you share your own copy, keep it private or rely on those protections. Never move personal files out of the numbered folders.

## Make it yours

The whole system is plain text files: instructions written in English, plus small scripts. So you, or your AI assistant, can change how it works just by asking. For example:

- *"Make my resumes two pages, and put Education before Skills."*
- *"Add Australia to my target countries and set up its job sites."*
- *"Add a search for the job board seek.com.au."*
- *"Only show me jobs scoring 70 or more."*
- *"Add a command that drafts a LinkedIn summary from my facts."*

Any AI coding agent you ask (Claude Code, or others such as Codex or Cursor) starts from [`AGENTS.md`](AGENTS.md). That file explains how the system is laid out, which rules must never break, and how to test a change. [`docs/CUSTOMIZING.md`](docs/CUSTOMIZING.md) has step-by-step recipes for the most common changes.

## Questions

**Will it make things up to get me past the filters?** No. That is the point of it. It will tighten your wording to match the job ad's terms when your facts support them. Anything else goes on the "can't claim" list and into your learning plan. There is one exception, and it's off unless you turn it on: you can ask it to list a skill you're actively learning on one specific application. It keeps a record of every time you do, and it never puts that skill in your main resume or your work history ([details](framework/siloed-skills.md)).

**Does it apply to jobs for me?** No. It prepares everything; you read it and send it yourself.

**How long does setup take?** The first interview about your career takes a few sessions of 20 to 40 minutes. It's worth doing well, because everything else is built on it.

**Which countries does it work for?** Any country. `/market-setup` researches each one you target. The job-site tools cover LinkedIn, Indeed, Glassdoor and employers' own career pages; `/add-portal` adds a local job site.

**Does it cost anything besides Claude?** No. It uses free, public job listings and free software.

**Technical readers:** every command and option is in [`docs/USAGE.md`](docs/USAGE.md), how it fits together in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), and how each part was built in [`docs/BUILDING.md`](docs/BUILDING.md). Tests: `python -m unittest discover -s tests -t .`
