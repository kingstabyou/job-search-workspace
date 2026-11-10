# Design review ledger

A staff engineer's critique of the candidate's own work, kept for interview drills: what was built, the hard question an interviewer would ask, what would be better, and a line to say. Copy to `06-interview-prep/design-review-ledger.md` (personal, git-ignored) and replace the fictional example entry.

## How to use this file (read this first, every session)

**Rules for any model working from this ledger**

1. **Facts come from the knowledge bases and `01-career-facts/fact-ledger.md` only.** The "What was built" line of each entry cites its fact IDs. If the two disagree, the fact ledger wins: fix the entry.
2. **Everything under "Better" is said as "I would" or "next I would", never "I did".** None of it goes on a resume. It only becomes real work when it is built and recorded in the fact ledger.
3. **Basis matters.** `confirmed` means the candidate stated the design. `reconstructed` means the knowledge base filled it in from standard practice, so the critique may not fit the real system: ask before drilling it as fact. `process` means it is about how the work was run, not the code.
4. **Never invent a number, a tool or a reason** the candidate didn't give. Where the entry says "not recorded", the honest interview answer is "we didn't measure that, and I would now".
5. **Don't soften the critique, and don't turn it into self-criticism in an interview.** The spoken form is the "Say" line: what was built, the constraint at the time, what I'd change.

**What a session can do with it**

| Ask | Do this |
| --- | --- |
| "Challenge my design decisions", a mock design round on own work | Pick entries by `Severity: high` first. Ask the "Staff question" cold. Grade the answer against "Better" and "Why it was reasonable then". Record the result in the Drill log |
| "Why didn't you do X?" practice | Use the "Say" line as the model answer; push back once with the "Staff question" |
| Preparing a story for one work item | Read every entry with that `Item`, plus its approach-graph hindsight (`python tools/approach_graph.py show <item>`) |
| "What should I learn next from my own work?" | Section 2 (patterns), then the "Learn" lines, ranked by how many entries share them |
| A fact changes | Find entries citing that fact ID, reread "What was built", and correct or retire the entry |
| A new critique | Append an entry with the next `DR-` number in the same format; never renumber |

**Entry format** (keep it exactly, so entries can be parsed)

```text
### DR-nn · <short title>
- Item: <evidence-inventory id> · Area: <area> · Severity: high|medium|low · Basis: confirmed|reconstructed|process · Refs: <fact ids>
- What was built: ...
- Staff question: ...
- Critique: ...
- Better: ...
- Why it was reasonable then: ...
- Learn: ...
- Exercise: ...
- Say: "..."
```

Severity is about how much an interviewer or a production incident would punish the decision, not about blame.

Related: `06-interview-prep/approach-graph.toml` holds hindsight tied to outside sources (talks, articles; `framework/brain.md`); this ledger is the first-principles review. `study/system-design/` holds the concept cards the "Learn" lines point at.

## 1. The verdict in one paragraph

(After the first ten or so entries: what the work does well, and the one thing missing almost everywhere.)

## 2. Patterns across the entries

| # | Pattern | Entries | What to practise |
| --- | --- | --- | --- |
| P-1 | (e.g. **Nothing was measured**: no latency, size or before/after figure is on record) | DR-01 | Before building, write down the one number that would prove it worked |

## 3. <Employer or project>

### DR-01 · Carrier updates written straight to the database, no event for other teams
- Item: NW-TRACKING · Area: integration · Severity: medium · Basis: confirmed · Refs: F-002
- What was built: carrier updates written to PostgreSQL with idempotent upserts; duplicate shipment records ended (F-002).
- Staff question: "Another team now needs to react to every timeline change. How do they find out, without missing one or getting one for a rolled-back write?"
- Critique: nothing downstream can subscribe; publishing from the request path would lose events on a crash or send one for a rollback.
- Better: an outbox row in the same transaction, relayed to a queue; consumers idempotent by event ID.
- Why it was reasonable then: there were no downstream consumers, and one store kept the service simple.
- Learn: transactional outbox, CDC, at-least-once delivery.
- Exercise: add an outbox table and a relay to a small sample service; kill the relay mid-batch and show nothing is lost.
- Say: "We had no consumers, so idempotent upserts were enough. The day someone subscribes, I'd add an outbox rather than publish from the request path."

## Drill log

| Date | Entry | Asked as | How it went | Redo |
| --- | --- | --- | --- | --- |
| | | | | |
