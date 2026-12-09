#!/usr/bin/env python3
"""Zero-Server 6-Tab Offline HTML Command Center Dashboard Generator.

Aggregates local state from:
  - 03-applications/tracker.csv & 03-applications/*/
  - 05-upskilling/gap-tracker.md & 03-applications/divergence.json
  - 08-search/seen_jobs.json & rank queue
  - 09-dashboard/workspace.db (SM-2 Active Dojo mastery & company research cache)
  - 09-dashboard/sync-inbox/ (optional Dual-Agent Sync Bridge status)
  - study/lessons/ (all 12 offline pure-Python lesson decks)
  - framework/atlas-map.toml & optional 09-dashboard/portfolio.toml (System Atlas + Git telemetry)

Writes a self-contained, zero-server, dark-mode HTML file at `09-dashboard/dashboard.html`
(git-ignored) that opens directly in any browser via `file://` with zero external CDN calls.

Usage:
  python tools/dashboard.py [--out 09-dashboard/dashboard.html] [--db 09-dashboard/workspace.db]
"""
from __future__ import annotations

import argparse
import csv
import datetime as dt
import html
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import atlas as atlas_mod  # noqa: E402
import dojo as dojo_mod  # noqa: E402
import sync_bridge as sync_mod  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_OUT = ROOT / "09-dashboard" / "dashboard.html"
DEFAULT_DB = ROOT / "09-dashboard" / "workspace.db"


def _read_tracker() -> list[dict]:
    p = ROOT / "03-applications" / "tracker.csv"
    if not p.exists():
        return []
    try:
        with p.open("r", encoding="utf-8-sig", newline="") as f:
            return list(csv.DictReader(f))
    except Exception:
        return []


def _read_divergences() -> list[dict]:
    for p in (ROOT / "05-upskilling" / "divergence.json", ROOT / "03-applications" / "divergence.json"):
        if not p.exists():
            continue
        try:
            raw = json.loads(p.read_text(encoding="utf-8"))
            if isinstance(raw, list):
                return raw
            return raw.get("rows", raw.get("entries", []))
        except Exception:
            continue
    return []


def _read_seen_jobs() -> list[dict]:
    p = ROOT / "08-search" / "seen_jobs.json"
    if not p.exists():
        return []
    try:
        raw = json.loads(p.read_text(encoding="utf-8"))
        if isinstance(raw, dict):
            jobs = raw.get("jobs", raw.get("postings", list(raw.values())))
            return [j for j in jobs if isinstance(j, dict)]
        return [j for j in raw if isinstance(j, dict)] if isinstance(raw, list) else []
    except Exception:
        return []


def _read_gaps() -> list[str]:
    p = ROOT / "05-upskilling" / "gap-tracker.md"
    if not p.exists():
        return []
    lines = []
    for ln in p.read_text(encoding="utf-8", errors="replace").splitlines():
        if ln.startswith("| G-"):
            lines.append(ln)
    return lines[:40]


def _list_templates() -> list[str]:
    tdir = ROOT / "templates" / "resume"
    if not tdir.exists():
        return []
    return sorted(d.name for d in tdir.iterdir() if d.is_dir())


def _list_playbooks() -> list[str]:
    pdir = ROOT / "04-playbooks"
    if not pdir.exists():
        return []
    return sorted(
        str(p.relative_to(pdir)).replace("\\", "/")
        for p in pdir.rglob("*.md")
        if p.name.lower() != "readme.md"
    )


def collect_dashboard_data(db_path: Path = DEFAULT_DB) -> dict:
    if db_path.exists():
        dojo_snap = dojo_mod.dojo_status(db_path)
    else:
        dojo_snap = {
            "total": 0, "due": 0, "mastered": 0, "readiness_pct": 0.0,
            "sessions_logged": 0, "topics_rated": 0, "sd_cases_logged": 0,
            "by_bank": {}, "by_pillar": {},
        }
    atlas_snap = atlas_mod.full_snapshot()
    sync_snap = sync_mod.status_summary()
    apps = _read_tracker()
    seen = _read_seen_jobs()
    divs = _read_divergences()
    gaps = _read_gaps()
    return {
        "generated_at": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
        "apps": apps,
        "seen_jobs": seen[:100],
        "seen_total": len(seen),
        "divergences": divs,
        "gaps": gaps,
        "templates": _list_templates(),
        "playbooks": _list_playbooks(),
        "dojo": dojo_snap,
        "atlas": atlas_snap,
        "sync": sync_snap,
    }


def _e(s: object) -> str:
    return html.escape(str(s if s is not None else ""))


def render_dashboard_html(data: dict) -> str:
    apps = data["apps"]
    seen = data["seen_jobs"]
    divs = data["divergences"]
    dojo = data["dojo"]
    atlas = data["atlas"]
    sync = data["sync"]
    chk = atlas["check"]
    decks = atlas["decks"]
    portfolio = atlas["portfolio"]

    # Tab 1: Triage & Sponsorship
    seen_rows = "\n".join(
        f"<tr><td>{_e(j.get('company', j.get('employer', '-')))}</td>"
        f"<td>{_e(j.get('title', '-'))}</td>"
        f"<td><span class='badge'>{_e(j.get('status', j.get('permit_gate', 'seen')))}</span></td>"
        f"<td>{_e(j.get('score', '-'))}</td></tr>"
        for j in seen[:25]
    ) or "<tr><td colspan='4' class='muted'>No harvested postings yet. Run /scrape or tools/sponsorship.py evaluate.</td></tr>"

    # Tab 2: Applications & Templates
    app_rows = "\n".join(
        f"<tr><td>{_e(a.get('company', a.get('slug', '-')))}</td>"
        f"<td>{_e(a.get('role', a.get('title', '-')))}</td>"
        f"<td><span class='badge'>{_e(a.get('status', 'draft'))}</span></td>"
        f"<td>{_e(a.get('fit_score', a.get('score', '-')))}</td>"
        f"<td>{_e(a.get('updated', a.get('applied_date', '-')))}</td></tr>"
        for a in apps[:40]
    ) or "<tr><td colspan='5' class='muted'>No applications tracked yet. Run /apply or tools/tracker.py.</td></tr>"
    tpl_badges = " ".join(f"<span class='chip'>{_e(t)}</span>" for t in data["templates"])
    pb_items = "".join(f"<li><code>{_e(p)}</code></li>" for p in data["playbooks"]) or "<li class='muted'>None yet (opt-in via tools/retro_engine.py).</li>"

    # Tab 3: Dojo & 12 Offline Decks
    deck_cards = "\n".join(
        f"<div class='mini-card'><strong>{_e(d['slug'])}</strong>"
        f"<div class='muted'>{'Built offline HTML' if d['built_html'] else 'Run lesson_deck.py build'}</div>"
        f"<a class='link' href='../study/lessons/{_e(d['slug'])}/index.html'>Open Deck</a></div>"
        for d in decks
    )
    pillar_dojo = "\n".join(
        f"<tr><td>{_e(k)}</td><td>{v['total']}</td><td>{v['due']}</td><td>{v['mastered']}</td></tr>"
        for k, v in sorted(dojo.get("by_pillar", {}).items())
    ) or "<tr><td colspan='4' class='muted'>Run `python tools/dojo.py seed && python tools/dojo.py import-sd` to populate SM-2 cards.</td></tr>"

    # Tab 4: Divergences & Dual-Agent Sync
    div_rows = "\n".join(
        f"<tr><td>{_e(d.get('id', '-'))}</td><td>{_e(d.get('skill', '-'))}</td>"
        f"<td>{_e(d.get('application', d.get('app', '-')))}</td><td>{_e(d.get('status', 'active'))}</td></tr>"
        for d in divs
    ) or "<tr><td colspan='4' class='muted'>Zero active divergence debt (100% confirmed Lane 1).</td></tr>"

    # Tab 5: Gaps & Portfolio Telemetry
    gap_items = "".join(f"<li><code>{_e(g)}</code></li>" for g in data["gaps"]) or "<li class='muted'>No gaps recorded yet in 05-upskilling/gap-tracker.md.</li>"
    repo_rows = "\n".join(
        f"<tr><td>{_e(r['name'])}</td><td><code>{_e(r.get('branch', '-'))}</code></td>"
        f"<td><span class='badge {'warn' if r.get('status') != 'CLEAN' else 'ok'}'>{_e(r.get('status', '-'))}</span></td>"
        f"<td>{_e('; '.join(r.get('alerts', [])) or 'Synced & clean')}</td></tr>"
        for r in portfolio.get("repos", [])
    ) or "<tr><td colspan='4' class='muted'>Optional: copy templates/portfolio.example.toml to 09-dashboard/portfolio.toml for live Git backup monitoring.</td></tr>"

    # Tab 6: Interactive Offline System Atlas
    atlas_pillars_html = "\n".join(
        f"<div class='atlas-card'><h4>{_e(p['name'])}</h4><p class='muted'>{_e(p['summary'])}</p>"
        f"<div class='chip-row'>{''.join('<span class=\"chip\">' + _e(t) + '</span>' for t in p.get('tools', []))}</div>"
        f"<div class='muted small'>Skills: {_e(', '.join(p.get('claude_skills', []) + p.get('agent_skills', [])) or 'CLI only')}</div></div>"
        for p in atlas["pillars"]
    )
    cascade_rows = "\n".join(
        f"<tr><td><code>{_e(c['id'])}</code></td><td><strong>{_e(c['trigger'])}</strong></td>"
        f"<td>{' &rarr; '.join(_e(s) for s in c.get('steps', []))}</td></tr>"
        for c in atlas["cascades"]
    )
    intents_json = json.dumps(atlas["intents"]).replace("</", "<\\/")

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Job Search Workspace — Offline Command Center</title>
<style>
  :root {{ --bg:#0d1117; --card:#161b22; --border:#30363d; --text:#e6edf3; --muted:#8b949e; --accent:#58a6ff; --ok:#3fb950; --warn:#d29922; }}
  * {{ box-sizing:border-box; }}
  body {{ margin:0; font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif; background:var(--bg); color:var(--text); line-height:1.45; }}
  header {{ padding:18px 24px; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; }}
  header h1 {{ margin:0; font-size:1.25rem; }}
  .kpi-bar {{ display:grid; grid-template-columns:repeat(auto-fit,minmax(160px,1fr)); gap:12px; padding:16px 24px; }}
  .kpi {{ background:var(--card); border:1px solid var(--border); border-radius:8px; padding:12px 14px; }}
  .kpi .val {{ font-size:1.5rem; font-weight:700; color:var(--accent); }}
  .kpi .lbl {{ font-size:0.8rem; color:var(--muted); }}
  nav.tabs {{ display:flex; gap:6px; padding:0 24px; border-bottom:1px solid var(--border); flex-wrap:wrap; }}
  nav.tabs button {{ background:none; border:none; border-bottom:2px solid transparent; color:var(--muted); padding:10px 14px; cursor:pointer; font-size:0.9rem; }}
  nav.tabs button.active {{ color:var(--text); border-bottom-color:var(--accent); font-weight:600; }}
  main {{ padding:20px 24px; max-width:1280px; margin:0 auto; }}
  section.panel {{ display:none; }}
  section.panel.active {{ display:block; }}
  .card {{ background:var(--card); border:1px solid var(--border); border-radius:8px; padding:16px; margin-bottom:16px; }}
  table {{ width:100%; border-collapse:collapse; font-size:0.88rem; }}
  th, td {{ text-align:left; padding:8px 10px; border-bottom:1px solid var(--border); vertical-align:top; }}
  th {{ color:var(--muted); font-weight:600; }}
  .badge {{ display:inline-block; padding:2px 8px; border-radius:12px; font-size:0.76rem; background:#21262d; border:1px solid var(--border); }}
  .badge.ok {{ border-color:var(--ok); color:var(--ok); }}
  .badge.warn {{ border-color:var(--warn); color:var(--warn); }}
  .chip {{ display:inline-block; padding:2px 8px; margin:2px 4px 2px 0; border-radius:6px; font-size:0.76rem; background:#1f2937; color:#93c5fd; font-family:monospace; }}
  .grid-decks {{ display:grid; grid-template-columns:repeat(auto-fill,minmax(190px,1fr)); gap:10px; }}
  .mini-card {{ background:#0d1117; border:1px solid var(--border); border-radius:6px; padding:10px; }}
  .atlas-grid {{ display:grid; grid-template-columns:repeat(auto-fill,minmax(320px,1fr)); gap:12px; margin-bottom:16px; }}
  .atlas-card {{ background:#0d1117; border:1px solid var(--border); border-radius:8px; padding:12px; }}
  .atlas-card h4 {{ margin:0 0 6px 0; color:var(--accent); }}
  .muted {{ color:var(--muted); }}
  .small {{ font-size:0.8rem; margin-top:6px; }}
  .link {{ color:var(--accent); text-decoration:none; font-size:0.82rem; display:inline-block; margin-top:6px; }}
  input.search {{ width:100%; max-width:460px; padding:8px 12px; border-radius:6px; border:1px solid var(--border); background:#0d1117; color:var(--text); margin-bottom:12px; }}
</style>
</head>
<body>
<header>
  <div>
    <h1>Job Search Workspace — Offline Command Center</h1>
    <div class="muted small">Zero-server local dashboard &bull; Works with Claude Code &amp; Gemini CLI &bull; Generated {_e(data['generated_at'])}</div>
  </div>
  <div>
    <span class="badge {'ok' if chk['ok'] else 'warn'}">Atlas: {'PASS' if chk['ok'] else 'ISSUES'} ({chk['tools_total']} tools)</span>
    <span class="badge ok">Offline Decks: {len(decks)}</span>
  </div>
</header>

<div class="kpi-bar">
  <div class="kpi"><div class="val">{len(apps)}</div><div class="lbl">Tracked Applications</div></div>
  <div class="kpi"><div class="val">{data['seen_total']}</div><div class="lbl">Triaged Postings</div></div>
  <div class="kpi"><div class="val">{dojo.get('total', 0)}</div><div class="lbl">SM-2 Dojo Cards ({dojo.get('due', 0)} due)</div></div>
  <div class="kpi"><div class="val">{len(divs)}</div><div class="lbl">Active Divergences</div></div>
  <div class="kpi"><div class="val">{len(data['templates'])}</div><div class="lbl">Resume Templates</div></div>
  <div class="kpi"><div class="val">{len(sync.get('staged', []))} / {len(sync.get('inbound', []))}</div><div class="lbl">Sync Staged / Inbound</div></div>
</div>

<nav class="tabs" id="tabBar">
  <button class="active" data-tab="t1">1. Triage &amp; Sponsorship</button>
  <button data-tab="t2">2. Tracks &amp; Apps</button>
  <button data-tab="t3">3. Dojo &amp; 12 Offline Decks</button>
  <button data-tab="t4">4. Divergence &amp; Sync Bridge</button>
  <button data-tab="t5">5. Gaps &amp; Portfolio Git</button>
  <button data-tab="t6">6. Offline System Atlas</button>
</nav>

<main>
  <section id="t1" class="panel active">
    <div class="card">
      <h3>Recent Triaged Postings &amp; Permit Gates</h3>
      <table><thead><tr><th>Company</th><th>Role</th><th>Status / Gate</th><th>Score</th></tr></thead>
      <tbody>{seen_rows}</tbody></table>
    </div>
  </section>

  <section id="t2" class="panel">
    <div class="card">
      <h3>Installed ATS-Native Templates</h3>
      <div>{tpl_badges}</div>
      <h4 style="margin-top:14px;">Opt-In Retro-Architecture Playbooks &amp; Scenarios (<code>04-playbooks/</code>)</h4>
      <ul>{pb_items}</ul>
    </div>
    <div class="card">
      <h3>Tracked Applications (<code>03-applications/tracker.csv</code>)</h3>
      <table><thead><tr><th>Company</th><th>Role</th><th>Status</th><th>Fit Score</th><th>Updated</th></tr></thead>
      <tbody>{app_rows}</tbody></table>
    </div>
  </section>

  <section id="t3" class="panel">
    <div class="card">
      <h3>12 Offline Zero-Node Lesson Decks (<code>study/lessons/</code>)</h3>
      <div class="grid-decks">{deck_cards}</div>
    </div>
    <div class="card">
      <h3>SM-2 Active Recall Mastery (<code>tools/dojo.py</code>)</h3>
      <table><thead><tr><th>Pillar</th><th>Total Cards</th><th>Due Now</th><th>Mastered</th></tr></thead>
      <tbody>{pillar_dojo}</tbody></table>
    </div>
  </section>

  <section id="t4" class="panel">
    <div class="card">
      <h3>Divergence &amp; Siloed-Skill Debt Register</h3>
      <table><thead><tr><th>ID</th><th>Skill</th><th>Application</th><th>Status</th></tr></thead>
      <tbody>{div_rows}</tbody></table>
    </div>
    <div class="card">
      <h3>Optional Dual-Agent Sync Bridge (<code>09-dashboard/sync-inbox/</code>)</h3>
      <p class="muted">Coordinates verified facts, outcomes, interview signals, and graduated labs across Claude Code and Gemini CLI using local JSON envelopes. Never leaks <code>[RETRO-ARCH]</code> claims into confirmed facts.</p>
      <div>Staged Outbox: <strong>{len(sync.get('staged', []))}</strong> &bull; Outbound Sent: <strong>{len(sync.get('outbound', []))}</strong> &bull; Inbound Pending: <strong>{len(sync.get('inbound', []))}</strong></div>
    </div>
  </section>

  <section id="t5" class="panel">
    <div class="card">
      <h3>Live Portfolio Git Telemetry (<code>09-dashboard/portfolio.toml</code>)</h3>
      <table><thead><tr><th>Repository</th><th>Branch</th><th>Status</th><th>Alerts</th></tr></thead>
      <tbody>{repo_rows}</tbody></table>
    </div>
    <div class="card">
      <h3>Open Skill Gaps (<code>05-upskilling/gap-tracker.md</code>)</h3>
      <ul>{gap_items}</ul>
    </div>
  </section>

  <section id="t6" class="panel">
    <div class="card">
      <h3>Plain-Language Intent Finder ({len(atlas['intents'])} Intents)</h3>
      <input class="search" id="intentSearch" placeholder="Type what you want to do (e.g. cover letter, sponsorship, workday, dojo)...">
      <div id="intentResults"></div>
    </div>
    <div class="card">
      <h3>6 System Pillars ({chk['tools_total']} Python Tools &bull; {len(atlas['ast_edges'])} AST Import Edges)</h3>
      <div class="atlas-grid">{atlas_pillars_html}</div>
    </div>
    <div class="card">
      <h3>12 Mandatory Change Cascades</h3>
      <table><thead><tr><th>ID</th><th>When You...</th><th>Cascade</th></tr></thead>
      <tbody>{cascade_rows}</tbody></table>
    </div>
  </section>
</main>

<script>
const INTENTS = {intents_json};
document.querySelectorAll('#tabBar button').forEach(btn => {{
  btn.addEventListener('click', () => {{
    document.querySelectorAll('#tabBar button').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('section.panel').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(btn.dataset.tab).classList.add('active');
  }});
}});
function renderIntents(q) {{
  const box = document.getElementById('intentResults');
  const low = (q || '').toLowerCase().trim();
  const hits = INTENTS.filter(it => !low || (it.phrase + ' ' + it.command + ' ' + it.tool).toLowerCase().includes(low)).slice(0, 10);
  box.innerHTML = '<table><thead><tr><th>Goal</th><th>Command</th><th>Tool</th></tr></thead><tbody>' +
    hits.map(h => `<tr><td>${{h.phrase}}</td><td><code>${{h.command}}</code></td><td><code>${{h.tool}}</code></td></tr>`).join('') +
    '</tbody></table>';
}}
document.getElementById('intentSearch').addEventListener('input', e => renderIntents(e.target.value));
renderIntents('');
</script>
</body>
</html>
"""


def generate_dashboard(out_path: Path = DEFAULT_OUT, db_path: Path = DEFAULT_DB) -> dict:
    data = collect_dashboard_data(db_path=db_path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(render_dashboard_html(data), encoding="utf-8")
    return {
        "dashboard_html": str(out_path),
        "tools_mapped": data["atlas"]["check"]["tools_total"],
        "atlas_ok": data["atlas"]["check"]["ok"],
        "decks": len(data["atlas"]["decks"]),
        "apps": len(data["apps"]),
        "generated_at": data["generated_at"],
    }


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Generate zero-server 6-tab offline Command Center HTML dashboard")
    ap.add_argument("--out", default=str(DEFAULT_OUT))
    ap.add_argument("--db", default=str(DEFAULT_DB))
    args = ap.parse_args(argv)
    res = generate_dashboard(out_path=Path(args.out), db_path=Path(args.db))
    print(json.dumps(res, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
