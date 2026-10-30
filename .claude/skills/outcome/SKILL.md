---
name: outcome
description: >
  /outcome - Record what happened to an application: sent, interview stages, offer, rejection,
  no response. Moves the tracker row (through tools/tracker.py), archives exactly what was sent,
  marks the ledger facts the resume used, keeps outcome.md, drafts follow-up and thank-you notes
  for the candidate to send, batch-closes applications that went quiet, and suggests
  calibrating the fit framework once outcomes accumulate. Triggers on: /outcome, I applied,
  I got an interview, I was rejected, follow up on my application, application status.
argument-hint: "[<company> [<role>] [<status>]] | followup [<days>|<company>] | stale [<days>]"
allowed-tools: Read, Write, Edit, Glob, Grep, Bash(python tools/divergence.py *), Bash(python3 tools/divergence.py *), Bash(python tools/tracker.py *), Bash(python3 tools/tracker.py *), WebFetch, AskUserQuestion
---

# /outcome - Record the result of an application

`/apply` drafts; the candidate sends; `/outcome` records what happened next. It writes:

- `03-applications/tracker.csv`: the row's status, date and notes, only through `tools/tracker.py`;
- `03-applications/<slug>/outcome.md`: stages reached, feedback, resolution;
- `03-applications/<slug>/sent/`: copies of exactly what was sent;
- `01-career-facts/fact-ledger.md`: `Used in` for every fact the sent resume relied on.

It records data; it never edits the fit framework, the profile or a resume. Adapted from ai-job-search's `/outcome` (MIT).

## Status vocabulary

`drafted` → `applied` → `interview` → `offer` → `hired`, or a close at any point: `rejected`, `no_response`, `offer_declined`, `withdrawn`.

- **Final:** `hired`, `rejected`, `no_response`, `offer_declined`, `withdrawn` (the legacy spellings `no response` / `offer declined` read the same).
- **Open:** everything else. `drafted` is open but nothing was sent, so it is never "quiet" and never followed up; its only clock is the deadline.

`outcome.md` uses its own `Status:` values: `in_progress` until resolved, then `hired`, `offer_declined`, `rejected`, `no_response`, `interview_only` (interviews happened, then the process stalled without a decision) or `withdrawn`.

## Step 0: Arguments

| `$ARGUMENTS` | Do |
| --- | --- |
| empty | Step 1's table of open applications; ask which to update |
| `<company> [<role>] [<status>]` | Update that application (Step 2); a status word in the arguments is taken as what happened |
| `followup [<days>]` | Follow-up branch over applications quiet for `<days>` (default 10) |
| `followup <company>` | Draft a follow-up for that application now |
| `stale [<days>]` | Stale sweep over applications quiet for `<days>` (default 60) |

## Step 1: Load

```bash
python tools/tracker.py list --open          # or: list --company "<company>" [--role "<role>"]
```

Each row comes with `folder`, `days_quiet` (from the date or the latest dated note), `followups` and `deadline_flag` (`soon` within 7 days, `passed`).

Without a target, show a numbered table: company, role, status, date, deadline (🔥 soon, ⚠ passed), days quiet, follow-ups. `drafted` rows go under their own heading, "Drafted, not sent", with days quiet blank; a **passed deadline on a drafted row** gets one plain line (documents written, never sent, now likely unsendable). Under the table: "Some have gone quiet: want follow-up drafts?" when any submitted row is 10+ days quiet with fewer than two follow-ups, and "`/outcome stale` can close the ones quiet for 60+ days" when any is.

With a target: one match proceeds; several are listed to choose from. None means the candidate applied outside `/apply`: collect company, role, date sent, channel and the posting URL, run `tracker.py upsert` and then `status --status applied --date <date>`, create the folder, and archive the posting (Step 3).

## Step 2: What happened

Ask, if the arguments didn't say, then classify:
- **Sent** (from `drafted`): the date it was sent and the channel.
- **Progress:** a screen or interview scheduled or done, an offer received.
- **Resolution:** hired, offer declined, rejected (at which stage), no response (never impose a cutoff: say how long it's been and let them decide), withdrawn, or interviews that stalled.

Collect without interrogating, one or two open questions: dates of the stages, feedback in the employer's words where remembered, what they'd do differently, what the employer seemed to value. Concrete beats polished.

If the candidate mentions a new fact about their own work while telling the story (a number, a correction), follow the ledger workflow in the same turn (`.claude/skills/onboard/SKILL.md` § Ground rules).

## Step 3: Archive and outcome.md

In `03-applications/<slug>/` (the row's `folder`):

1. **When the application is sent** (status leaves `drafted`): copy, never move, `resume.pdf`, `resume.tex` and, if present, `cover-letter.md` and `form-answers.md` into `sent/`. Files already in `sent/` stay: the archived copy is what was sent. If the candidate sent something else (an edited file), ask them to drop it into `sent/` or describe the difference.
2. **Siloed skills:** if the application has register rows, `python tools/divergence.py sent --app <slug> --date <date sent>`. Rows already sent stay as they are.
3. **Facts used:** read the `% Facts:` comment at the top of `sent/resume.tex` and add `03-applications/<slug>` to `Used in` for each of those ledger entries (`fact-ledger.md` § Rules). Without the comment, list the facts the bullets rely on, show the candidate, and record them after a yes.
3. **`posting.md`** missing (an application made outside `/apply`): fetch the `source` URL per `framework/web-research.md`; if it's dead, ask the candidate to paste it or write a stub saying it's unavailable. Never reconstruct a posting.
4. **`outcome.md`**: create it from `.claude/skills/apply/templates/outcome.md` on the first update. Tick each stage reached with its date, append dated notes (never rewrite earlier ones), and change `Status:` from `in_progress` only on resolution, with `Date resolved:`. Re-running on the same application appends; it never duplicates.
5. **Thank-you note:** when this update ticks a newly completed interview stage, offer one ("A short thank-you note to the interviewers is standard: want a draft?"). Draft it under the follow-up rules below.

## Step 4: Tracker

```bash
python tools/tracker.py status --company "<company>" --role "<role>" --status <status> --date <YYYY-MM-DD> --note "<short note>"
```

The tool appends a dated note, sets `date` to the submission date when a row leaves `drafted`, and refuses to change a closed row without `--force` (use it only when the candidate says the close was wrong, e.g. a "rejected" role that came back). Notes are plain text; the tool handles commas and quoting.

## Follow-up branch

**Candidates:** submitted and open (`applied` or `interview`), quiet at least the threshold (default 10 days), fewer than two follow-ups. Show them (company, role, days quiet, follow-ups, channel, contact) and draft only for the ones picked.

**Each draft:**
1. Every claim comes from the files in `sent/` and `posting.md`: no new skills, numbers or experience.
2. 60-120 words, in the application's language and the cover letter's register: to the `contact_person` if any, else the team; one sentence of continued interest in the specific role; one concrete reminder of fit from the sent documents; one polite question about timing. No pressure, no "just checking in".
3. Shaped for the channel: email (with a subject reusing the role and requisition ID), LinkedIn message (shorter, no subject) or portal message.
4. Iterate until the candidate is happy.

**Logging**, only once they say they sent it: `python tools/tracker.py note --company "<company>" --role "<role>" --note "followed up"` (it adds today's date), and save the text as `followup-<YYYY-MM-DD>.md` in the folder. Not sent: log nothing.

**Stop at two.** After a second silent follow-up, don't offer a third: say how long it's been and offer to record `no_response`. If the candidate mentions a real reply (interview, rejection), leave the branch and record it through Step 2.

## Stale sweep

**Candidates:** `applied` or `interview` rows quiet for the threshold (default 60 days). None: say the tracker is up to date and stop. Otherwise:

```
## Quiet applications (<K> quiet for <N>+ days)
| # | Company | Role | Sent | Days quiet | Follow-ups | Status | Proposed |
```

Ask: **all** (close every one as `no_response`), **select** (numbers), or **skip**. Write nothing before the answer. For each confirmed row: `tracker.py status ... --status no_response --note "quiet <N> days"`, and in `outcome.md` set `Status: no_response`, `Date resolved:` today and a note.

## Step 5: Calibration

Count the folders whose `outcome.md` has a final status. With 3 or more (or 2 that share a pattern: the same role type rejected at the screen twice, one sector always silent), suggest a calibration pass:

> You now have <N> resolved applications. Want to compare their fit scores with how far each got (`framework/fit-framework.md` § Calibration)? If interviews keep coming from Moderate Fit roles, or Strong Fit roles keep stalling, one dimension's reading is off.

Run it only on a yes, and present findings as suggestions; changes to the framework or the candidate's targets happen only with their agreement. Never quietly bend scores.

## Step 6: Confirm

> **Recorded for <Role> at <Company>.**
> - Tracker: <old status> → <new status> (<date>)
> - `outcome.md`: <stages ticked, notes added, resolution>
> - Archived in `sent/`: <files>, or what was left in place and why
> - Fact ledger: `Used in` added to <F-ids>

Interview scheduled or coming up: suggest `/interview <company>` for a prep pack and `/mock-interview loop <company>` to practise. Hired: congratulate them warmly first; this is what the whole workspace is for.

## Rules

1. **Record, don't interpret.** Calibration is a suggestion the candidate approves.
2. **The archived copy is the sent copy.** Files in `sent/` are never overwritten by later drafts.
3. **Never fabricate.** A dead posting gets a pasted copy or a stub; feedback is recorded as the candidate reports it.
4. **Drafts only.** Follow-ups and thank-you notes are text for the candidate to send; this skill never sends, emails or submits anything.
5. **At most two follow-ups**, and **no batch close without confirmation.**
6. **The tracker changes only through `tools/tracker.py`.**
