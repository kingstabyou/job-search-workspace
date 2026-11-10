# Round mocks: code review, pair programming, API design, bring your own system

Four mock rounds for formats that senior loops use beside coding and system design (topics `round-review`, `round-pair`, `api-design`, `round-byos`). Each is run live by Claude, scored out of 100, pass 70. Coding, behavioural and technical mocks are run by `/mock-interview`; low-level design is in `low-level-design/cases.md`.

**Rules for every mock here**

- Material is written fresh each time and never reused. Nothing from the lesson decks' worked examples, the mock repos or a feed source the candidate has read the answer to.
- Run it as an interviewer: give the prompt, answer only what's asked, hold the time, and don't teach until the debrief.
- Debrief: the score per line, the weakest line, what a strong answer would have added, one thing to redo. Then add a row to `06-interview-prep/mock-log.md` and suggest a feed rating (`python tools/question_feed.py rate <topic> <0-3> "<what they showed>"`), set only with the candidate's agreement.
- Anything the candidate says about their own work is checked against the knowledge base and fact ledger. Flag any claim that doesn't trace to them, and any open ledger item used as fact.

---

## 1. Code review mock ("run my code review mock", 30 minutes)

**What the round tests:** whether you find what matters in someone else's change, rank it, and say it in a way a junior could act on.

**Set-up.** Claude writes a pull request of 60 to 100 lines of Java (Spring Boot service code by default; say "in Python" or "React" for those), with a two-line description of what it's meant to do, and saves it to a fresh file outside the workspace. It plants 7 to 9 issues across these kinds, and at least one thing that is done well:

- one correctness bug (wrong condition, off-by-one, null path)
- one concurrency or transaction problem (shared mutable field in a singleton bean, `@Transactional` self-invocation, check-then-act)
- one security problem (string-built SQL, a secret or personal data in a log line, missing authorisation check)
- one resource or performance problem (N+1 query, unclosed resource, unbounded list)
- one error-handling problem (swallowed exception, generic 500, lost cause)
- one design smell (a method doing three jobs, a boolean flag parameter, duplicated logic)
- one test gap (no test for the failure path, or a test that asserts nothing)
- one or two style points that don't matter much (naming, a magic number)

**Flow.** 12 minutes to read alone and take notes. Then the candidate presents their review as they would write it on the pull request. Then two follow-ups: "Which one comment would you insist on before merge, and why?" and "The author pushes back on that comment. What do you say?"

| Line | Points |
| --- | ---: |
| Found the correctness, concurrency and security issues | 30 |
| Found the resource, error-handling and test issues | 15 |
| Ranked them: blocking vs should-fix vs optional, and didn't lead with style | 20 |
| Each comment says what's wrong, why it matters in production, and a concrete fix | 15 |
| Tone: about the code, not the person; noted what was done well; asked where intent was unclear | 10 |
| Handled the pushback with reasons, not rank | 10 |

Mark down: a list of nitpicks with the bug missed; "this is wrong" with no reason; rewriting the whole change in the review.

**Own work to bring in:** any review tooling or review practice in the candidate's knowledge base. Only as the knowledge base words it.

## 2. Pair programming mock ("run my pair programming mock", 50 minutes)

**What the round tests:** building one thing in stages with another person: keeping earlier parts working as requirements grow, and collaborating while doing it.

**Set-up.** Claude designs one problem in four parts where each part builds on the last, and reveals one part at a time. The candidate codes in their own editor (Java by default) and pastes or describes each part; Claude plays a collaborative interviewer who answers questions and will give a hint if asked (a hint costs points on that part only). No AI assistant unless the candidate asks for the AI-assisted variant.

Shape of a good problem: part 1 a small core (15 lines), part 2 a second operation, part 3 a rule that forces a change in the data structure, part 4 a constraint such as time, capacity, ordering or concurrency. Example of the shape only, never to be used: a key-value store, then delete and count, then nested transactions, then expiry.

**Flow.** Part 1: 10 minutes. Parts 2 and 3: 12 minutes each. Part 4: 12 minutes, usually unfinished, which is normal. Each part: the candidate restates it, asks questions, says their approach, codes, and runs or dry-runs one case.

| Line | Points |
| --- | ---: |
| Parts 1 and 2 correct and running | 25 |
| Part 3: adapted the design without a rewrite, earlier behaviour still passes | 20 |
| Part 4: sound approach, even if unfinished | 10 |
| Clarified before coding each part; named edge cases | 15 |
| Code a colleague could extend: names, small functions, no dead code | 10 |
| Tested or dry-ran each part before moving on | 10 |
| Collaboration: thought aloud, used the interviewer's input, said when stuck | 10 |

Mark down: silence; starting over at part 3; skipping the run and finding part 1 broken at part 4.

## 3. API design mock ("run my API design mock", 40 minutes)

**What the round tests:** designing an HTTP API that other teams could build against, and fitting it into a system that already exists.

**Set-up.** Claude describes a small existing service in six to eight lines (its resources, two existing endpoints, who calls it) and a new capability to add. A different domain each time. The candidate writes the design as text: endpoints, request and response bodies, status codes.

**Flow.** 5 minutes of questions (who calls it, volumes, sync or async, who's allowed). 20 minutes to design. 15 minutes of follow-ups, picked from: "the client times out and retries the create", "there are two million rows to list", "a field needs renaming next quarter", "the operation takes 40 seconds", "two users edit the same record", "what does the error body look like?", "who may call this?".

| Line | Points |
| --- | ---: |
| Asked about consumers, volumes and constraints first; stated assumptions | 10 |
| Resources and URLs: nouns, sensible nesting, consistent naming | 15 |
| Methods and status codes used correctly (201 with Location, 202 for async, 204, 400 vs 404 vs 409 vs 422) | 15 |
| Request and response bodies: clear fields, ids, timestamps, no leaking of internal structure | 10 |
| Idempotency for retried writes; pagination, filtering and sorting for lists | 15 |
| Errors: one consistent body with a code and message, validation detail, no stack traces | 10 |
| Change over time: versioning, adding fields safely, deprecating | 10 |
| Auth and authorisation, rate limits, concurrency control (ETag or version) where it applies | 10 |
| Fits the existing service's conventions; communication | 5 |

Mark down: verbs in URLs (`/createOrder`); 200 for everything; offset pagination on a huge, changing list with no mention of cursors; no answer for the retry.

**Study first:** System Design Recap chapter 6 (APIs and auth); the practice page's REST module.

## 4. Bring-your-own-system mock ("run my bring-your-own-system mock", 45 minutes)

**What the round tests:** whether you can present something you built as a design, defend its decisions, and say what you'd change. It's a system design interview where the system is yours.

**Set-up.** The candidate picks a work item, or Claude picks one of the items the feed marks as core for `round-byos` and `bh-project`. Before starting, Claude runs `python tools/evidence_scan.py ask "<the item>"` and `python tools/approach_graph.py show <ids>`, reads the item's knowledge-base section, and opens the matching `DR-` entry in `design-review-ledger.md`. **The knowledge base decides what counts as true.**

**Flow.**
1. **Present (10 min).** The problem and who had it; the constraints; the design in one picture described in words; their part in it.
2. **Deep dive (20 min).** Claude asks as a senior interviewer: why this and not the obvious alternative; what the data looks like; what happens when a part fails; how it was tested and monitored; the numbers (volumes, timings) and where they come from; the hard question from the `DR-` entry.
3. **Hindsight (10 min).** What they'd do differently now, and what they'd build next. This part is "I would", never "we did".
4. **Debrief (5 min).**

| Line | Points |
| --- | ---: |
| Problem and constraints clear to someone outside the domain, in under 3 minutes | 15 |
| The design explained at the right level: components, data flow, their own part separated from the team's | 20 |
| Decisions defended with the alternative and the trade-off | 20 |
| Failure, testing and operations: what broke or could, how it was known | 15 |
| Hindsight: a real weakness named, a concrete improvement, kept as "I would" | 15 |
| Every claim traces to the knowledge base; numbers stated with their basis; no open ledger item used as fact | 10 |
| Time and communication | 5 |

Mark down, and say so plainly in the debrief: any claim the knowledge base doesn't support; "we" throughout with no "I"; a description of the architecture that the knowledge base contradicts (a monolith called microservices, say); a hindsight answer that's really a boast.

After the mock: if the candidate recalled a fact that isn't recorded, it goes through the fact-ledger workflow in the same turn. Log the drill in `06-interview-prep/design-review-ledger.md`'s Drill log as well as in `mock-log.md`.

