---
name: interview-dojo
description: Run interactive Staff-level SM-2 spaced-repetition active-recall sessions, timed 45-minute System Design mocks (100-pt rubric), 152-question practice drills, Sev-1 Production Incident War Rooms, and Submitted-PDF Consistency Briefs tracked locally in 09-dashboard/workspace.db. Triggers on: drill me, quiz me, dojo, war room, timed system design mock, consistency brief, spaced repetition, prep for interview.
---

# Active Interview Dojo & Consistency Brief Skill

## Capabilities
1. **SM-2 Active Recall (`tools/dojo.py`):**
   - `python tools/dojo.py seed` & `import-sd` (loads general Staff cards + `study/system-design/cards.toml` into `09-dashboard/workspace.db`).
   - `python tools/dojo.py quiz --count 5` -> ask questions WITHOUT showing answers first, grade the user's spoken/typed response 1–5 honestly, then log via `dojo.py log --card <ID> --score <1-5>`.
2. **Timed 45-Min System Design Mocks (`CASE-01..12`, 100-pt rubric, pass 70):**
   - `python tools/dojo.py case list` or `case CASE-01` -> run interactive 45-minute mock, score across the 7 rubric buckets, and log via `dojo.py case CASE-01 --case-score <0-100>` (automatically propagates honest 0–3 mastery into `topic_ratings`).
3. **Practice Drills & Topic Ratings:**
   - `python tools/dojo.py practice --topic spring-config --level 3` (152 general practice Qs from `study/interview-feed/practice.toml`, strictly practice-only).
   - `python tools/dojo.py rate <topic_id> --rating 0..3` -> updates `topic_ratings` feeding Demand x Deficit x Recency ranking (`python tools/question_feed.py next --recency`).
4. **Sev-1 Production Incident War Rooms:**
   - `python tools/dojo.py war-room --id 1..5` -> present alert & metrics symptom first, probe triage commands/hypotheses/mitigation/postmortem step by step.
5. **Submitted-PDF Consistency Brief (`tools/prep_brief.py`):**
   - Before any real interview round, run `python tools/prep_brief.py <app> --stage recruiter|tech|design|hm|final` so the candidate reviews the exact PDF in front of the panel against confirmed facts, open caveats, divergence debt, and `defense-packet.md`.
6. **Capture Real Interview Questions (`wt-3`):**
   - After any round, run `python tools/dojo.py record-interview --company "<Co>" --round tech --question "..."` to feed real demand back into the study queue.
