# Decision log

A job search runs for months across many sessions, and each session starts cold. The decision log is the workspace's memory between them: what was decided and why, what worked, what didn't, tool quirks and workarounds, and every correction the candidate made to how Claude works. Reading it first stops the next session repeating a dead end or re-litigating a settled choice.

It lives at `decision-log.md` in the workspace root: personal, git-ignored, blocked by `tools/privacy_check.py`. Create it from the template below on first use.

## When to read it

At the start of a session, the sections relevant to the work at hand (all of it if it's short). A row that names a file, flag or command is a record of what was true then: check it still exists before relying on it.

## When to write it

Before ending a session that did any of these, add one row each, newest first:

- **Decided** something that should hold next time (a threshold, a source to stop using, which of two resumes to send).
- **Hit a dead end** (a board that blocks every fetch, an approach that didn't move the score).
- **Found a workaround** or a tool quirk (an engine that needs two passes, a board whose dates are always blank).
- **Was corrected** by the candidate on how to work ("don't suggest X", "always ask before Y"): also note it where it binds (`targets.md`, the review ledger's Rules, a skill's rules).

Not every session needs a row; a session that only ran a command as designed doesn't.

## What a row holds

One line per row, no personal data beyond what the workspace already holds in its personal folders (no contact details, no third parties' names; an employer applied to is fine in this personal file but never in a commit message).

## Template

```markdown
# Decision log

Newest first. One line per row. Read at the start of a session; add rows before ending one that decided something, hit a dead end or found a workaround (framework/decision-log.md).

## Decisions

| Date | Area | Decision | Why | Status |
| --- | --- | --- | --- | --- |

## What worked and what didn't

| Date | Finding | What to do next time |
| --- | --- | --- |

## Tool quirks and workarounds

| Date | Tool or site | Quirk | Workaround |
| --- | --- | --- | --- |

## Corrections from the candidate

| Date | What they said (their words) | Where it now binds |
| --- | --- | --- |
```

`Status` is `active`, `superseded by <date>` or `reversed`. A decision is never deleted: a later row supersedes it, so the history of why stays readable.
