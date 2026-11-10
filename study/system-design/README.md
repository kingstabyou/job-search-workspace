# System design coach

A test bank, timed design cases, spaced review and a study page, on top of the interview feed (`framework/interview-feed.md`): the topics, demand and ratings come from the feed, so there is one taxonomy and one set of ratings. Links to the candidate's own work come from the approach graph (`framework/brain.md`). Nothing here makes anything claimable.

Ask in plain words ("quiz me on caching", "mock design round", "what should I study for system design"); the `system-design` skill runs it.

## Files

| File | What it holds |
| --- | --- |
| `cards.toml` | 109 cards (`SD-###`), each with feed topic ids, a level, the question, the answer key and a trap. Its header says which feed topics are in scope |
| `cases.toml` | 11 design cases (`CASE-##`) for timed mocks: prompt, clarifying questions, numbers, API, data, design, follow-ups and failure drills. The rubric is in its header |
| `cheatsheet.html` | The study page: eight chapters, each with self-checks. Open it in a browser or publish it as an artifact |
| `06-interview-prep/system-design/log.toml` | Every answer given, scored (personal). Written by `sysdesign.py log` |

A personal copy of `cards.toml` or `cases.toml` in `06-interview-prep/system-design/` wins over the shipped one: that is where `ev` (inventory items to bring in as an example) and `mine` (how far the candidate's work backs a case) go. A `story` case (the candidate's own system told as design) belongs there too.

## The loop

1. **Diagnose:** `python tools/sysdesign.py next` ranks in-scope topics by interview demand x gap, raised by weak scores and due reviews.
2. **Learn:** read that chapter of the study page, or ask Claude to explain the topic.
3. **Quiz:** `python tools/sysdesign.py quiz [--topic T] [-n 5]` picks due cards first, then the weakest topics, one level at a time (recall, why, apply, defend).
4. **Log:** `python tools/sysdesign.py log SD-060 1 "missed the consumer dedup"`. A 0 comes back tomorrow, a 1 in two days, a run of 2s after 3, 7, 21 and 60 days. `log` suggests a feed rating when the evidence supports one.
5. **Mock:** `python tools/sysdesign.py case CASE-02` prints the prompt; work it for 45 minutes; `--key` prints the answer, follow-ups and failure drills. Log the score: `log CASE-02 <0-100>`.
6. **Progress:** `python tools/sysdesign.py status`. Cheat sheet for one topic: `python tools/sysdesign.py sheet <topic | domain | words>`.

## Levels and ratings

| Card level | Asks you to | A solid answer supports feed rating |
| --- | --- | --- |
| recall | name it: definitions, lists, numbers | 1 can name it |
| why | explain the mechanism or trade-off | 2 can explain it |
| apply | diagnose and fix a scenario | 2 can explain it |
| defend | hold a position under follow-ups | 3 can defend it |

Grade 2 for the core points given unprompted, 1 for partly or with hints, 0 for missed. A mock of 75 or more counts as defending its topics.

## Rules

- **Claim levels.** Answers and designs are general knowledge. When the candidate brings in their own work: "we did" only for what the knowledge base records, "I would" for the rest.
- **Honest grading.** Record what was shown, not what was hoped.
- **Interview prep never closes a gap.** Only real work in the fact ledger does.

`python tools/sysdesign.py check` validates ids, topics, sources and inventory references, and lists asked in-scope topics with no card.
