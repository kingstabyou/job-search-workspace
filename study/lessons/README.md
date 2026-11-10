# Lesson decks

Phone-friendly courses that teach from zero and then test. Dense recap pages and flashcards lose a learner who doesn't already know the topic; a lesson that explains one idea at a time, with one running example, then tests it, doesn't.

| Deck | Folder | Lessons, steps, terms, cards |
| --- | --- | --- |
| Java and Concurrency | `java-core/` | 8, 50, 89, 73 |
| Low-Level Design | `low-level-design/` | 7, 44, 42, 52 |
| React and TypeScript | `react-typescript/` | 6, 51, 94, 68 |

Open a deck's `index.html` in a browser, or publish it as an artifact with a `db` capability so ratings are saved across devices.

## How it's built

- `_engine/template.html` is the shared page: Learn, Cards and Words tabs, tap-to-define terms, one step per screen. Don't put content in it.
- `<deck>/deck.js` is the content: five constants (`DECK`, `MODS`, `LESSONS`, `GLOSS`, `CARDS`). Field meanings are in the docstring of `tools/lesson_deck.py`; `react-typescript/deck.js` is the model to copy.
- `python tools/lesson_deck.py build <deck>` checks the content and writes `<deck>/index.html`. `python tools/lesson_deck.py check` validates every deck (needs Node.js).
- The question feed reads `deck.js` as a study page, so a topic's keywords found in a deck raise its "study" level. Run `python tools/question_feed.py write` after adding a deck.

## What the page saves

In an artifact with a `db`, two collections; in a plain browser, the same in local storage only.

| Collection | Fields | Meaning |
| --- | --- | --- |
| `lessons` | `lesson`, `r` (`clear`, `partly`, `lost`), `at` | The learner's rating at the end of a lesson. The latest record per lesson counts |
| `reviews` | `card`, `m` (lesson id), `r` (`knew`, `shaky`, `miss`), `at` | One record per card rating |

When asked to check lesson ratings or practice scores: read both collections, re-explain every `partly` or `lost` lesson step by step in different words, and suggest a feed rating (`question_feed.py rate`) only from what was shown. A `clear` lesson with mostly `knew` cards is at most rating 1 to 2; rating 3 needs a drill with follow-ups.

## Writing rules

1. **Teach before naming.** Explain the idea in plain words with the deck's one running example, then give the term an interviewer uses. Never open a step with a definition.
2. **One idea per screen.** A step is about 60 to 150 words plus at most one code block. The checker flags steps over 190 words.
3. **Every term is in `GLOSS`** with a one-line plain meaning, and is listed in the `w` of the step that introduces it.
4. **Glossary patterns must not catch ordinary English.** Patterns are regular expressions matched on word boundaries, longest first; add `true` as the sixth field for case-sensitive terms (API, DOM, React). Read a built step to confirm.
5. **Step text is HTML; code blocks and card questions are plain text.** In step strings write `&lt;` for a literal `<` and use `<code>`, `<b>`, `<i>` only.
6. **Bridge from what the learner knows** (for these decks: Java and Spring), and say where the comparison stops.
7. **Cards come after the lesson and test its content**, one fact or one scenario each, 10 to 12 a lesson.
8. **Each lesson says how the topic is asked**: the stock question, the trap, and a senior-level framing sentence.
9. **Nothing in a deck is a claim about anyone's work.** Where study could be mistaken for experience, say so ("studied, not something to claim").
10. Plain English, short sentences, no em dashes.
