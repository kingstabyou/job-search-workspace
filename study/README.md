# Study material (shared, general knowledge)

Everything in this folder is general engineering knowledge, written in plain words. Nothing here is a claim about anyone's work, and nothing here is personal: progress, ratings and logs are written to `06-interview-prep/` (git-ignored).

| Folder | What it is | Tool |
| --- | --- | --- |
| `interview-feed/topics.toml` | The interview topic taxonomy: 185 topics in 21 domains that questions are mapped to | `tools/question_feed.py` (`framework/interview-feed.md`) |
| `interview-feed/practice.toml` | 152 practice-only interview questions across backend, distributed systems, cloud & concurrency | `tools/dojo.py practice` |
| `system-design/` | System design coach: 109 question cards with answer keys, 11 timed design cases with a rubric, and a study page (`cheatsheet.html`) | `tools/sysdesign.py`, `tools/dojo.py` |
| `lessons/` | 12 zero-Node offline HTML lesson decks (`ai-engineering`, `api-security`, `behavioural`, `cloud`, `coding`, `java-core`, `lab-tutorial`, `low-level-design`, `react-typescript`, `scaling`, `spring`, `sql`) | `tools/lesson_deck.py`, `tools/study_hub.py` |
| `war-rooms/sev1-scenarios.md` | 5 generic Sev-1 production incident war-room drills (payments, cascading timeouts, cache stampede, consumer lag, blue-green rollback) | `tools/dojo.py war-room` |
| `low-level-design/cases.md` | Eight timed low-level design and machine coding cases, with the coach's key | run by agent as a mock |
| `round-mocks.md` | Mock rounds for code review, pair programming, API design and bring-your-own-system | run by agent as a mock |

Ask in plain words: "quiz me on caching", "mock design round", "teach me React from the start", "run my low-level design mock". The `system-design` and `interview-feed` skills pick the right tool.

**Mock keys are spoilers.** `low-level-design/cases.md`, `round-mocks.md` and `cases.toml` hold the answers the coach grades against. Don't read a case before being mocked on it.

## Adding to it

- A new system design card or case: `study/system-design/cards.toml` or `cases.toml`, then `python tools/sysdesign.py check`. Links to your own work (`ev`, `mine`) go only in a personal copy under `06-interview-prep/system-design/`.
- A new topic: the shipped taxonomy here if it's general; your own links in `06-interview-prep/interview-feed/topics.toml`.
- A new lesson deck: see `lessons/README.md`.
