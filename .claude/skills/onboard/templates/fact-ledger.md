# Fact ledger

One entry per fact that a resume, cover letter or interview answer could rely on. The knowledge bases hold the narrative; this file holds the **state** of each fact: where it came from, what changed, and where it was used.

## Statuses

| Status | Meaning | Claimable? |
| --- | --- | --- |
| `open` | A question with no answer yet | No. It goes on an application's **Cannot claim** list |
| `provisional` | From a document and not yet confirmed in conversation, or confirmed with a caveat | Only as worded, with the caveat in mind |
| `confirmed` | The candidate stated or confirmed it; their words and the date are recorded | Yes |
| `superseded` | Replaced by a later entry (linked) | No |

## Rules

- **Never edit `Original`.** Changes go in `Current` and `History`.
- **Confirming or correcting a fact**, in the same turn: update the knowledge base text, set the status here with the candidate's words verbatim and the date, update `skills.md` if a skill depends on it, and remove it from the state file's open list.
- **Application sent:** add the application folder to `Used in` for every fact it relied on, so a later correction shows which sent documents carried the old wording.
- **IDs are never reused or renumbered.** New entries go at the end.

## Facts

<!-- Copy this block for each fact.

### F-001 · <short name>
- **Status:** open | provisional | confirmed | superseded
- **Role:** <role-slug> (or `profile`)
- **Scope:** solo | owned | drove | led (N people) | contributed | team
- **Basis (numbers only):** measured | estimated (<how>) | recalled
- **Source:** conversation <date> | <document name>
- **Original:** "<first wording, never edited>"
- **Current:** <the wording applications may use>
- **Confirmation:** candidate, <date>: "<verbatim quote>"
- **Confidential:** no | yes (public-safe wording: "<...>")
- **Used in:** <application folders>
- **History:**
  - <date>: <what changed and why>
-->
