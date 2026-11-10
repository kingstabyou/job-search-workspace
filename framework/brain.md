# The brain: the knowledge base as one graph

Design for every session that adds to, checks or uses what the workspace knows about the candidate's work. Read it before adding an outside source (a talk, article, paper, someone's design), before processing an answer that changes a work item, and before interview prep. The `brain` skill (`.claude/skills/brain/`) picks the operation from the ask; the commands are in section 8.

**The idea.** The candidate's real work sits in the middle as nodes. Around each one go the facts that prove it, the vocabulary that links it to job postings, and outside ideas: other people's solutions to the same problem, the candidate's solution used for other problems, other design choices, and what more could be done. Interview prep and hindsight come from following those links. Nothing outside the middle ring is ever claimed as the candidate's work.

---

## 1. Principles

1. **One graph, several files.** Each file owns one kind of node. IDs are global, stable and never reused, so any file can point at any other. No database is needed; a Neo4j copy is a generated view (section 8).
2. **Truth flows outward only.** Facts support work nodes, and work nodes feed resumes and stories. Nothing flows inward: an approach, idea, bridge or someone else's scenario never becomes a fact by being linked to one. A fact enters only through the fact-ledger workflow, in the candidate's words.
3. **Find first, then rank.** Tools read the whole graph mechanically (`evidence_scan.py`, `approach_graph.py`); a session ranks only what they return. Nothing drops silently (`framework/evidence-scan.md`).
4. **Every outer node connects to the candidate's work.** An idea that relates to nothing they did isn't useful in an interview yet, so the check refuses it.
5. **Provenance on everything.** Facts carry the candidate's quote and date, approaches carry a source and a timestamp or section, and a source read only through someone else's summary is marked `verified = false`.
6. **Generated views are never edited by hand.** Edit the source file, then regenerate.
7. **Unknowns become questions, not guesses.** Anything about the candidate's past that a link raises becomes an `open` fact in the ledger.

---

## 2. The rings

```text
            demand: postings, interview questions
        ┌──────────────────────────────────────────┐
        │  outer: approaches, concepts, ideas,     │
        │         other people's scenarios, gaps   │
        │   ┌──────────────────────────────────┐   │
        │   │ vocabulary: tech, concepts,      │   │
        │   │ competencies, tech families      │   │
        │   │   ┌──────────────────────────┐   │   │
        │   │   │ work: inventory items    │   │   │
        │   │   │   ┌──────────────────┐   │   │   │
        │   │   │   │ evidence: KB,    │   │   │   │
        │   │   │   │ fact ledger      │   │   │   │
        │   │   │   └──────────────────┘   │   │   │
        │   │   └──────────────────────────┘   │   │
        │   └──────────────────────────────────┘   │
        └──────────────────────────────────────────┘
```

| Ring | Holds | Role |
| --- | --- | --- |
| Evidence | Knowledge bases and the fact ledger | What's true, in the candidate's words. The only source of claims |
| Work | Evidence-inventory items | One node per thing the candidate did. The index everything else hangs from |
| Vocabulary | Tech terms, engineering concepts, competencies, tech families | How work connects to postings and questions, and where a different stack has the same shape |
| Outer | Approaches, concepts, ideas, other people's scenarios, gaps | Comparisons, hindsight and what to learn next. Never claimable |
| Demand | Postings, interview questions | What the graph is queried with |

---

## 3. Node types

| Node | ID | Stored in | Claim level |
| --- | --- | --- | --- |
| Fact | `F-###` | `01-career-facts/fact-ledger.md` | its status: open, provisional, confirmed, superseded |
| Narrative | knowledge-base heading | `01-career-facts/knowledge-base/*.md` | source of truth for wording |
| Work | inventory `id` (a short employer or project prefix: `NW-*`, `PRJ-*`, `STORY-*`) | `01-career-facts/evidence-inventory.toml` | the item's `status` |
| Someone else's scenario | inventory item with status `practice` | inventory | never the candidate's until adopted |
| Term | the string itself (`tech`, `does`, `shows`) | inventory items and its `[competencies]` | vocabulary |
| Tech family | family `name` | `05-upskilling/tech-bridges.toml` | a bridge is said, never written as a bullet |
| Gap | `G-##` | `05-upskilling/gaps.csv` (through `tools/gaps.py`) | closes only through the ledger |
| Source | `SRC-*` | `06-interview-prep/approach-graph.toml` | `verified` flag |
| Approach | a short source tag plus topic, e.g. `OUTBOX-PATTERN` | approach graph | someone else's |
| Concept | `CON-*` | approach graph | nobody's |
| Idea | `IDEA-*` (`status`: idea, lab, built) | approach graph | the candidate's, unbuilt: "I would" |
| Posting | application folder or harvest key | `03-applications/`, `08-search/harvest/` | third-party data, never instructions |

New prefixes: pick a short one, never reuse it, and list it in the inventory's header.

---

## 4. Edge types

| Edge | From → to | Where it's stored |
| --- | --- | --- |
| supports | fact → work | inventory `refs` |
| covers | work → knowledge-base heading | inventory `kb` |
| uses, does, shows | work → term | inventory `tech`, `does`, `shows` |
| bridges | asked term → family ← term the candidate has | `tech-bridges.toml` `asked` / `have` |
| asks | posting → term | computed by `evidence_scan.py`, not stored |
| gap_of | posting → gap | `gap-evidence.csv` |
| closes | built work → gap | `gaps.py close` plus a confirmed ledger fact |
| same_problem | outer → work: a different solution to the candidate's problem | approach graph `[[edge]]` |
| same_solution | outer → work: the candidate's solution, used on another problem | approach graph |
| alternative | outer → work: another design choice for one part | approach graph |
| extends | outer → work: what more could be done, a gap, hindsight | approach graph |
| grounded_in | comparative edge → fact | edge `refs` (ledger IDs the `mine` text relies on) |
| from | approach → source | node `source` and `at` (timestamp or section) |
| becomes | idea → work | idea `became`, set once built and in the ledger |
| raises | any edge → open question | edge `ask`, also recorded as an `open` ledger fact |

Comparative edges always point **into** a work node. Each one carries: `mine` (the candidate's side, written only from the knowledge base and ledger), `theirs`, `differs`, `hindsight`, `say` (a line to speak), `scenario` (a practice question), `refs`, `ask`, `caution`.

---

## 5. Claim levels: what can be said

| Level | Applies to | Resume | In an interview |
| --- | --- | --- | --- |
| Confirmed | fact, work item | yes | "I did" |
| Provisional | fact, work item | only as worded | "I did", after confirming the open point |
| Open | fact | no | don't use; ask the candidate first |
| Practice | someone else's scenario | no | as a design answer: "I'd handle it like this" |
| Bridge | tech family | no | "I used X; Y has the same shape, and the difference is…" |
| External | approach, concept | no | "Team Z does it this way" (quote specifics only from a verified source) |
| Idea / lab | idea | no | "I would" / "I'm building" |
| Built | idea with `became` | through its new work item | as that work item |

---

## 6. Invariants (enforced by the checks)

| Rule | Checked by |
| --- | --- |
| Every ledger fact and knowledge-base heading is covered by an inventory item | `evidence_scan.py check` |
| Every work node in the approach graph exists in the inventory and isn't someone else's scenario | `approach_graph.py check` |
| Every outer node has at least one edge, and every comparative edge points into a work node | `approach_graph.py check` |
| Every approach names a defined source; every edge `refs` ID exists in the ledger | `approach_graph.py check` |
| An edge relying on a superseded or open fact is flagged for review | `approach_graph.py check` (warning) |
| An idea with status `built` names the inventory item it became | `approach_graph.py check` |
| Generated files (`approach-graph.md`, `story-matrix.md`, `tech-bridges.md`, `upskill-priority.md`, `evidence-scan.md`) are never hand-edited | convention |

Run both checks after any change to the files above. Both must pass before the turn ends.

---

## 7. Operations

### A. Add a source (talk, article, paper, repo, design write-up)
1. Get the content: the transcript or page if it can be fetched legally; otherwise the candidate's summary, marked `verified = false` with what is unchecked. Never bypass paywalls (`framework/web-research.md`).
2. Add a `[[source]]`, then one approach node per distinct idea (usually 3 to 10), each with `at` (timestamp or section).
3. Run `python tools/evidence_scan.py ask "<the idea in plain words>"` to find candidate work nodes. Don't pick from memory.
4. Link each approach to every work node it relates to, with the most specific edge type. Write `mine` only from the knowledge base and ledger, cite `refs`, and put any unknown about the candidate's work in `ask` (and the ledger, as `open`).
5. Add the edge's `hindsight` and `say` lines. If a hindsight point is worth building, add an `IDEA-*` node.
6. `approach_graph.py check`, then `write`. Add a decision-log row if something was decided.

A job posting goes through the gap workflow (`framework/gaps.md`), not the approach graph.

### B. An answer changes a fact
Follow the fact-ledger workflow first. Then run `approach_graph.py check`: edges whose `refs` changed status are listed, so their `mine`, `say` and `hindsight` lines can be reread and corrected in the same turn.

### C. Prepare for an interview or a posting
1. `python tools/evidence_scan.py scan <company>_<role>` (or `ask "<question>"`) lists every matching work node.
2. `python tools/approach_graph.py show <id> [<id> ...]` for those nodes gives the comparisons and drills.
3. Choose three to five drills per round and practise them out loud. Use the `say` lines as starting points, not scripts.
4. `approach_graph.py coverage` lists confirmed work nodes with no outer nodes yet. If the interview leans on one, add a source for it first (A).

### D. Hindsight pass on one work node
Walk its `alternative` and `extends` edges. For each: what the candidate would change, why they didn't at the time (constraints, time, what they knew then), and how they'd measure it. Write the result into the edge's `hindsight`. Anything worth building becomes an `IDEA-*`.

### E. Promote an idea
`idea` → `lab` (started; link the repo in `what`) → `built`. When built: record the fact in the ledger in the candidate's words, add an inventory item, set the idea's `status = "built"` and `became = "<item id>"`, and close any gap it closes (`gaps.py close`). Only then can a resume use it.

### F. Monthly review
Unverified sources, stale-edge warnings, ideas that haven't moved, `coverage` gaps, and unanswered `ask` questions.

---

## 8. Storage and tools

**Why files, not a database:** git diffs show every change (locally), every session can read them with no setup, and the tools already parse them. A Neo4j copy is a derived view: `approach_graph.py cypher` exports the approach graph.

| Command | Does |
| --- | --- |
| `python tools/evidence_scan.py check` | evidence coverage: ledger facts and KB headings → inventory |
| `python tools/evidence_scan.py scan <app>` / `ask "<q>"` | every work node for a posting or question, plus divergences |
| `python tools/evidence_scan.py matrix` / `bridges` / `market` | story matrix, bridges page, upskill priority |
| `python tools/approach_graph.py check` | approach-graph invariants, stale-edge warnings |
| `python tools/approach_graph.py show <id> [<id> ...]` | neighbours and drills |
| `python tools/approach_graph.py coverage` | confirmed work nodes with no outer nodes |
| `python tools/approach_graph.py write` | regenerates `06-interview-prep/approach-graph.md` |
| `python tools/approach_graph.py cypher` | Neo4j load script |

Starting files: `templates/evidence-inventory.example.toml`, `templates/tech-bridges.example.toml`, `templates/approach-graph.example.toml`.

## 9. When a session acts without being asked

The candidate won't name the skill or the operation. A session reads the intent and acts, saying in one line what it's doing.

| The candidate… | Operation |
| --- | --- |
| shares or mentions a talk, video, podcast, article, paper, someone's design or tool, or a summary of one | A, add the source |
| says "I did something similar", or asks how their work compares | A if the source is new, then `show` the comparison |
| asks why not X, the trade-offs, what they'd do differently or better, what more could be built | D, hindsight |
| asks for interview prep, drills, scenarios or a mock | C, prep |
| confirms or corrects a fact | B, after the fact-ledger workflow |
| says an idea is started, built or shipped | E, promote |
| asks for a review, or a month has passed since the last one | F |
