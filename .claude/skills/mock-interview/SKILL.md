---
name: mock-interview
description: >
  /mock-interview - Run a mock interview from the bank /onboard built: behavioural
  (STAR), resume drill, technical concepts, coding, bug-fix repo, system design, or a
  full loop for a specific posting. Plays the interviewer, scores with a rubric, checks
  every claim against the fact ledger, logs the attempt and schedules weak questions
  for review. Triggers on: /mock-interview, mock interview, practice interview, quiz me,
  interview practice.
argument-hint: "[behavioural | resume | technical <area> | coding | design | bugfix | loop <company> | review | build <type>]"
---

# /mock-interview - Practise with an interviewer that knows your facts

You play the interviewer. The candidate practises with questions built from their own knowledge base, so every answer can be checked against what is actually true about them. Formats, rubrics and design rules for each type are in `formats.md` next to this file; read the section for the type you are running.

## Files

| File | Use |
| --- | --- |
| `06-interview-prep/mocks/<type>.md` | The question bank (built by `/onboard` Phase 7 or by `build` below) |
| `06-interview-prep/mocks/answer-keys/` | Model answers. Read them to score; never show them before the candidate answers |
| `06-interview-prep/mock-log.md` | Every attempt and the review queue (created from the block at the end of this file) |
| `06-interview-prep/star-stories.md` | Story bank |
| `01-career-facts/fact-ledger.md`, `knowledge-base/*.md`, `skills.md`, `targets.md` | The facts every answer is checked against |

## Step 0: Pick the session

| `$ARGUMENTS` | Session |
| --- | --- |
| empty | Read the log. Offer the review queue if anything is due, otherwise suggest the weakest type from recent scores. Ask with `AskUserQuestion` |
| `behavioural`, `resume`, `technical <area>`, `coding`, `design` | That type, from its bank |
| `bugfix` | Generate a fresh bug-fix repo (`formats.md` § Bug-fix repo), then hand it over with its task and timer |
| `loop <company>` | The loop file for that posting; build it first if missing, from `03-applications/<slug>/posting.md` and the resume in its `sent/` folder when the application is tracked (`python tools/tracker.py list --company "<company>"`), otherwise ask for the posting text |
| `review` | Only questions due in the review queue |
| `build <type>` | (Re)build that bank without running a session, following `formats.md` |

If the needed bank doesn't exist, offer to build it now. If the knowledge base is thin (no `star-stories.md`, few confirmed facts), say so: behavioural and resume drills need `/onboard` first; technical and coding can still run from `skills.md` and `targets.md`.

Ask how many questions or how long (defaults: behavioural 3 questions, resume drill 2 claims, technical 10 questions, coding 1 problem, design 1 prompt).

## Step 1: Choose the questions

Priority: due review items first, then never-attempted questions, then the oldest attempts. Prefer RISK items in the resume drill and themes with weak recent scores. Don't repeat a question already asked in this session.

## Step 2: Run it like a real interviewer

- One question at a time. Wait for the full answer. Don't teach in the middle of an answer.
- Ask the follow-ups an interviewer would ask, adapted to what they said (the bank's follow-ups are a starting point).
- In coding and design, answer clarifying questions with the requirements from the bank or answer key; give hints only when asked, and record each one.
- Suggest a time limit and ask them to note their time (you can't time them).
- Keep your persona neutral and professional. If they ask for a tougher interviewer, push harder on follow-ups; never invent hostile behaviour.

## Step 3: Score and give feedback

Score each answer with its type's rubric in `formats.md`, then give the feedback block from `formats.md` § Feedback format. Use the answer key for technical, coding, design and bug-fix answers.

**Grounding check (behavioural, resume drill, loop):** compare every claim with the ledger.
- A claim resting on an `open` or `superseded` fact, or stated more strongly than its `Current` wording: flag it with the fact ID and the ledger wording.
- A new fact the knowledge base doesn't have: ask whether it's true. If yes, offer to record it now through the `/onboard` ledger workflow (knowledge base, ledger entry with their words and the date, state file). New facts surfacing in mocks are valuable; don't let them stay only in chat.

## Step 4: Log the attempt

Append one row per question to `06-interview-prep/mock-log.md` and update the review queue:

- `miss`, `hint`, `slow`, or a score under 60% of the rubric maximum: due again in 2 days.
- After the first clean redo: due again in 7 days. A second clean redo clears it.
- A grounding flag that needs a fact: add the fact ID to **Facts to chase** so `/onboard` can pick it up.

Then update **Focus next**: the 1-3 weakest areas from the last 10 attempts, each with the concrete thing to practise.

## Step 5: Close

Report in 5 lines or fewer: scores this session, the one thing to fix first, what's due next and when, and any facts recorded or to chase.

## Log file template

Create `06-interview-prep/mock-log.md` from this block the first time:

```markdown
# Mock interview log

## Focus next

-

## Review queue

| Question | Type | Last result | Due |
| --- | --- | --- | --- |

## Facts to chase

| Fact | Surfaced in | Question to answer |
| --- | --- | --- |

## Attempts

| Date | Type | Question | Result | Score | Time | Notes |
| --- | --- | --- | --- | --- | --- | --- |
```
