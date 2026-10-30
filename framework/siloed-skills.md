# Siloed skills (opt-in)

The rest of this workspace keeps one rule absolute: a resume claims only what the career facts support. Some candidates decide, with open eyes, to list a skill they are still learning on one application's resume, because a recruiter's keyword search or an ATS knockout question would otherwise hide them. This file describes the mode that lets them do that **without the claim leaking anywhere else**, and keeps every such skill on a to-do list until real work makes it true.

It is **off by default**. Nothing in `/apply`, `/resume-review` or any other command proposes a siloed skill. It exists because a candidate asked for it; the workspace's job is then to keep the exception small, visible and temporary.

## Turning it on

The candidate sets one row in `01-career-facts/targets.md`:

| | |
| --- | --- |
| Siloed skills (opt-in; framework/siloed-skills.md) | on |

Before they do, show them the risks below. Turning it on changes nothing by itself: each skill still needs its own request.

## What a siloed skill is, and is not

| It is | It is not |
| --- | --- |
| A skill or tool name in one application's **skills lines** | A bullet, a project sub-heading, the headline, a cover-letter sentence or a form answer |
| Requested by the candidate, in their words, for a named application | Something `/apply` suggests, or carries over from another application on its own |
| Recorded as a row in the divergence register (`tools/divergence.py`) | A fact: it never enters the fact ledger, a knowledge base, `skills.md` or `profile.md` |
| Counted in the resume checker's keyword match | Counted in the fit score: fit stays on the facts, so the 60% gate means what it always meant |
| Open until a confirmed fact makes it real | Closed by better wording, a course certificate the candidate can't defend, or time |

Every other rule still binds. The application's **Cannot claim** list is unchanged: a requirement that needs a bullet-level claim ("3+ years of X", "built Y in production") stays there, and no siloed skill turns it into a bullet. Work-authorization, language and other gate answers are never siloed.

## The flow

1. **Request.** The candidate asks, naming the skill and the application ("put Kafka in the skills line for the Acme one; I'm doing the course"). Ask once for their basis: a course, a side project in progress, use at work they haven't recorded yet (that last one is a fact question for `/onboard`, not a silo). Their answer goes in the row, as given, including "none".
2. **Register before editing.** `python tools/divergence.py add --skill "Kafka" --app acme_backend --where "Skills: Messaging" --quote "<their words>" --basis "<their basis>" --gap G-07 --risk "<what an interviewer will ask>" --prep "<what to learn before an interview>"`. The tool refuses when the mode is off, when the application folder doesn't exist, and when the skill is already backed by a confirmed fact (then it's simply claimable). Link the gap the skill belongs to (`tools/gaps.py`), adding it if it isn't tracked yet.
3. **Edit the skills line only**, then build and run the checker as usual. `python tools/divergence.py check --app <slug>` must pass: it fails if a registered skill appears in a bullet, a sub-heading or the headline, or has fallen off the resume while its row is still active.
4. **Write it into the application**: `fit-analysis.md` § Application-only skills (one row per skill, its register ID, the interview risk, and the "Before an interview" prep), and the best-fit plan's gap list. The fit score is not recomputed.
5. **Sent.** `/outcome` runs `divergence.py sent --app <slug>` when the application goes out; from then on the row stays on record, because an interviewer has read it.
6. **Interview.** `/interview` puts every sent row at the top of the risk list with its prep, and `/mock-interview` drills the follow-up questions. The candidate's honest answer is the bridge ("I'm learning it: here's what I've built so far"), never a story the facts don't hold.
7. **Make it real.** The project or course work happens (`/upskill project`). `/upskill done` records it as a confirmed fact, then `divergence.py real --skill <skill> --fact F-xx` closes every row of that skill. Only now can the master resume and other applications list it, through the normal rules.

If the candidate changes their mind before sending, take the skill off and `divergence.py withdraw D-xx --reason "<why>"`.

## Never

- On the master resume. `divergence.py check` (no `--app`) flags an open siloed skill on `02-resume/resume.tex`.
- Reused on a second application without a second request. `add` reports the other applications a skill already appears on, so you can ask; "same as the Acme one" counts as a request for that skill and that application.
- In a bullet, a project heading or the headline, however it's worded; in a cover letter or a form answer; as a yes to an ATS knockout question ("Do you have 3+ years of Kafka?" is answered from the facts).
- Written to the fact ledger, a knowledge base, `skills.md` or `profile.md`.

## Risks to show the candidate before they turn it on

- **The interview.** A listed skill invites "tell me about a time you used it". The prep column exists for that; a candidate who can't hold a two-minute conversation on it should not list it (the same defend test as `skills.md`).
- **AI screening reads it as weak.** Graders of the HiredScore kind look for evidence in work history: a skill only in a skills line comes back as *partly met* ("listed, no project use"). A silo helps recruiters' keyword searches and ATS keyword filters; it does little for an AI grade (`/screen-sim` shows both).
- **Background checks and references** cover employers, titles and dates, not skills lines, but a reference asked about a skill will answer truthfully.
- **Employer and market norms.** Some employers treat any inaccurate resume content as grounds to withdraw an offer. The candidate owns that judgment; the register makes sure they can always see what they listed and where.

## How this was built

The personal system this framework came from first refused every unbacked skill. In practice, the candidate wanted a few keyword-filter skills on specific applications while they learned them. Refusing outright pushed those edits outside the workspace, where nothing tracked them. Allowing them freely would have let them spread into bullets, the master and later applications. The middle path has four parts:
- an explicit per-application request;
- skills lines only;
- a register that is also the learning backlog;
- one mechanical check, so the boundary doesn't depend on memory.

A finding from running it: a skills-line-only skill lifted recruiter-search matches but not AI grades. That shows up in `/screen-sim` and is why the fit score never counts it. To extend this (another resume template, cover letters), make `divergence.py check` parse the new format, and keep the rule that the tool, not the prose, holds the boundary.
