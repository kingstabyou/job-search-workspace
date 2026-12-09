# 09-dashboard

Personal local state, generated offline Command Center HTML, and optional Dual-Agent Sync Inbox. Personal and git-ignored, except this README.

| Path | What lives here | Created by |
| --- | --- | --- |
| `workspace.db` | Local SQLite database storing SM-2 Active Dojo review history, 0–3 topic ratings, timed SD mock logs, `wt-3` real-interview logs, 30-day company research cache, and optional sync envelope audit | `tools/dojo.py`, `tools/sponsorship.py`, `tools/sync_bridge.py` |
| `dashboard.html` | Self-contained 6-tab offline HTML Command Center (Triage, Tracks, SM-2 Dojo + 12 Offline Decks, Applications & Divergence, Gaps & Portfolio, System Atlas) — opens directly via `file://` | `tools/dashboard.py` |
| `state-snapshot.json` | Plain-text JSON export of user progress & review history | `tools/dojo.py snapshot` |
| `portfolio.toml` | Optional list of local Git repositories / Twin Labs to monitor for backup alerts and lab graduation (see `templates/portfolio.example.toml`) | Candidate |
| `sync-inbox/` | Optional local Dual-Agent Sync Inbox (`agent-a/`, `agent-b/`, `outbox/`) if you run both Claude Code and Gemini on the same search | `tools/sync_bridge.py` |
