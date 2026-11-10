# Evidence scan: finding and ranking stay separate

A session judging "what's relevant" can hide something that is. So every review of a posting, every resume tailoring and every interview prep starts with a mechanical scan of the whole evidence inventory, and only then does anyone rank what came back. Tool: `tools/evidence_scan.py`; data: `01-career-facts/evidence-inventory.toml` (one item per story, system, project or skill, pointing at the knowledge base and ledger) and `05-upskilling/tech-bridges.toml` (same shape, different tech). Start both from `templates/`.

## When it runs

| Moment | Command |
| --- | --- |
| `/apply`, before the fit analysis | `python tools/evidence_scan.py scan <company>_<role>` → `evidence-scan.md` in the application folder (a `pipeline.py` step) |
| `/rank`, for each posting read in full | `python tools/evidence_scan.py scan --jd <file>` or `--harvest <key>` |
| `/interview` and mocks, per likely question | `python tools/evidence_scan.py ask "<question>"` |
| After a fact is added or a knowledge-base heading changes | add or update the inventory item, then `python tools/evidence_scan.py check` must pass |
| After a change that affects evidence | re-run `matrix`, `bridges` and `market` |

## What to do with the report

1. **Report every divergence to the candidate, unprompted:** each place the posting departs from the record, by tier (provisional or open, same shape but different tech, missing), plus the gates. For each, take the ladder in order:
   1. reword or bridge (the bridge line from `tech-bridges.md`, spoken or in a cover letter, never a bullet);
   2. ask: it may be real work that was never written down (record the answer through the fact-ledger workflow);
   3. upskill, priced from `upskill-priority.md`;
   4. leave it visible (Cannot claim, gap tracker).
2. **Go through "Matched but not on this resume"** and say which items were left out and why. Nothing drops by default.
3. **A story can fit on a different stack.** Bridge it in speech or a cover letter, or build the scenario in a lab; a bullet or story never changes which technology was used.
4. **The scan finds candidates; it doesn't read the posting.** The Cannot claim list in `fit-analysis.md` is still written by hand, with the report beside it. "Read these yourself" lists the lines the scan couldn't judge.

## Tiers

| Tier | Meaning | On a resume |
| --- | --- | --- |
| direct | a confirmed work item uses the term | yes |
| provisional | only provisional, open, coursework or personal-project evidence | only as the ledger words it |
| bridge | the candidate has another member of the same tech family | no: say the bridge |
| missing | nothing on record | no: gap tracker |

Planned projects and someone else's scenarios never count as evidence. Coverage numbers are term matching, not a fit score.
