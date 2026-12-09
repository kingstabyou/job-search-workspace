#!/usr/bin/env python3
"""Submitted-PDF Consistency Brief & Stage-Tailored Interview Prep Pack (`tools/prep_brief.py`).

Before any interview round (`recruiter | tech | design | hm | final`), inspects the EXACT
resume PDF (`sent/resume.pdf` if sent, else `resume.pdf`) that the interviewer holds and
generates `interview-prep-<stage>.md` anchored by Section 1: **Consistency Brief**:
  1. Exact PDF text-layer hash (`v-<8hex>`)
  2. Active siloed / divergence skills overlapping this application (`05-upskilling/resume-divergence.md`)
  3. Open or provisional facts in `01-career-facts/fact-ledger.md` (caveat reminders)
  4. `defense-packet.md` link (mandatory when Lane 2A/2B was used)
  5. Matching timed SD mock (`study/system-design/cases.toml`), practice Qs & 12 offline decks!

Usage:
  python tools/prep_brief.py <app_slug_or_dir> --stage recruiter|tech|design|hm|final
"""
from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import dojo  # noqa: E402
import study_hub  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
STAGES = ("recruiter", "tech", "design", "hm", "final")


def _pdf_text_and_hash(app_dir: Path) -> tuple[str, str, str]:
    candidates = [app_dir / "sent" / "resume.pdf", app_dir / "resume.pdf"]
    pdf_p = next((p for p in candidates if p.exists()), None)
    if not pdf_p:
        return ("", "unbuilt", "")
    text = ""
    try:
        import pymupdf
        with pymupdf.open(pdf_p) as doc:
            text = "\n".join(pg.get_text("text") for pg in doc).strip()
    except Exception:
        pass
    norm = re.sub(r"\s+", " ", text).strip()
    h8 = "v-" + hashlib.sha256(norm.encode("utf-8")).hexdigest()[:8] if norm else "unreadable"
    return (text, h8, pdf_p.name)


def _open_ledger_caveats(root: Path) -> list[dict]:
    ledger = root / "01-career-facts" / "fact-ledger.md"
    if not ledger.exists():
        return []
    txt = ledger.read_text(encoding="utf-8", errors="replace")
    out: list[dict] = []
    for m in re.finditer(r"^###\s+(F-\d+)\s*[·-]\s*(.+)\n((?:(?!^### )[\s\S])*)", txt, re.M):
        body = m.group(3)
        st_m = re.search(r"-\s*\*\*Status:\*\*\s*(\w+)", body)
        st = st_m.group(1).lower() if st_m else ""
        if st in ("open", "provisional"):
            out.append({"id": m.group(1), "title": m.group(2).strip(), "status": st})
    return out


def _divergence_overlap(app_slug: str, pdf_low: str, root: Path) -> list[dict]:
    div_json = root / "05-upskilling" / "divergence.json"
    if not div_json.exists():
        return []
    try:
        rows = json.loads(div_json.read_text(encoding="utf-8"))
        if isinstance(rows, dict):
            rows = rows.get("rows", [])
    except Exception:
        return []
    hits = []
    for r in rows:
        if r.get("status") in ("real", "withdrawn"):
            continue
        sk = (r.get("skill") or "").strip()
        for_app = (r.get("app") or "").lower() == app_slug.lower()
        on_pdf = bool(sk and sk.lower() in pdf_low)
        if for_app or on_pdf:
            hits.append({"id": r.get("id", "?"), "skill": sk, "status": r.get("status", "open"), "for_app": for_app, "on_pdf": on_pdf, "prep": r.get("prep", "")})
    return hits


def build_brief(app_dir: Path, stage: str = "tech", root: Path = ROOT) -> dict:
    st = stage.lower().strip()
    if st not in STAGES:
        raise ValueError(f"Unknown stage '{stage}'; choose from {STAGES}")
    pdf_txt, vhash, pdf_name = _pdf_text_and_hash(app_dir)
    jd_p = app_dir / "posting.md" if (app_dir / "posting.md").exists() else (app_dir / "jd.txt")
    jd_txt = jd_p.read_text(encoding="utf-8", errors="replace") if jd_p.exists() else pdf_txt
    plan = study_hub.build_plan(jd_txt, label=app_dir.name, root=root)
    caveats = _open_ledger_caveats(root)
    div_hits = _divergence_overlap(app_dir.name, pdf_txt.lower(), root)
    defense_exists = (app_dir / "defense-packet.md").exists()
    practice_qs = [q for q in dojo.load_practice_questions(root) if q["lvl"] == 3][:5]
    return {
        "app": app_dir.name,
        "stage": st,
        "generated_at": dt.date.today().isoformat(),
        "pdf_source": pdf_name or "missing",
        "version_hash": vhash,
        "defense_packet_exists": defense_exists,
        "divergence_overlap": div_hits,
        "open_fact_caveats": caveats[:10],
        "plan": plan,
        "practice_qs": practice_qs,
    }


def render_brief_md(data: dict) -> str:
    stage_notes = {
        "recruiter": "90-second career arc, exact dates/titles, work-authorization clarity, and role scope.",
        "tech": "Core language/framework internals, code reading, debugging trade-offs, and senior follow-ups.",
        "design": "45-minute structured System Design (requirements -> estimates -> data/API -> deep dive -> failure modes).",
        "hm": "STAR-L behavioral stories, cross-team ownership, conflict/failure/ambiguity depth, and honest gaps.",
        "final": "Executive synthesis across architecture, business impact, and concrete 30/60/90-day questions.",
    }
    lines = [
        f"# Interview Prep & Submitted-PDF Consistency Brief: `{data['app']}` (`{data['stage'].upper()}`)",
        "",
        f"- **Generated:** {data['generated_at']} | **PDF Inspected:** `{data['pdf_source']}` (`{data['version_hash']}`) | **Defense Packet:** `{data['defense_packet_exists']}`",
        f"- **Stage Focus:** {stage_notes[data['stage']]}",
        "",
        "---",
        "",
        "## 1. Submitted-PDF Consistency Brief (Never Contradict What the Panel Holds)",
        "",
        "- **Hard Rule (Readiness != Claimability):** Speak confirmed `[PROD]` work as *\"I built / operated\"*. Speak `04-playbooks/` hindsight, Approach Graph outer nodes, and Tech Bridges strictly as *\"I would\"* or *\"In my lab\"*.",
        "",
    ]
    if data["divergence_overlap"]:
        lines += ["### Active Divergence / Siloed Skills Overlapping This PDF (Review Risk & Honest Bridge!)", ""]
        for d in data["divergence_overlap"]:
            where = "ON PDF" if d["on_pdf"] else "REGISTERED"
            lines.append(f"- **`{d['id']}` (`{d['skill']}` · {where} · status=`{d['status']}`):** {d.get('prep') or 'Prepare honest bridge + lab proof.'}")
        lines.append("")
    else:
        lines.append("- **Divergence Clean:** No open siloed/divergence skills overlap this PDF.")
        lines.append("")

    if data["defense_packet_exists"]:
        lines.append("- **Defense Packet Ready:** Read `defense-packet.md` in this folder before entering the room.")
        lines.append("")

    if data["open_fact_caveats"]:
        lines += ["### Open / Provisional Fact Ledger Caveats (Do Not Over-Claim)", ""]
        for c in data["open_fact_caveats"]:
            lines.append(f"- **`{c['id']}` (`{c['status'].upper()}`):** {c['title']}")
        lines.append("")

    plan = data["plan"]
    lines += ["## 2. Offline Lesson Decks & Timed System Design Mocks", ""]
    for dk in plan["decks"][:5]:
        lines.append(f"- **Deck `{dk['name']}`** ({', '.join(dk['hits'][:3])}) -> `{dk['index_rel']}`")
    for sc in plan["sd_cases"]:
        lines.append(f"- **Timed SD Mock `{sc['id']}`:** {sc['title']} (`python tools/dojo.py case {sc['id']}`)")

    if data["stage"] in ("tech", "design", "final") and data["practice_qs"]:
        lines += ["", "## 3. Senior Follow-Up Practice Questions (`study/interview-feed/practice.toml`)", ""]
        for pq in data["practice_qs"]:
            lines.append(f"- **`{pq['id']}` (`{', '.join(pq['topics'][:3])}`):** {pq['question']}")

    if plan["not_covered"]:
        lines += ["", "## 4. Not Covered by Shipped Decks", ""]
        lines.append("- Prepare explicitly for: " + ", ".join(f"`{t}`" for t in plan["not_covered"]))

    return "\n".join(lines) + "\n"


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Generate Stage-Tailored Prep Pack + Submitted-PDF Consistency Brief")
    ap.add_argument("app", help="Application slug under 03-applications/ or folder path")
    ap.add_argument("--stage", default="tech", choices=list(STAGES))
    ap.add_argument("--root", type=Path, default=ROOT)
    ap.add_argument("--json", action="store_true")
    args = ap.parse_args(argv)
    app_dir = Path(args.app) if Path(args.app).exists() else (args.root / "03-applications" / args.app)
    if not app_dir.exists():
        sys.exit(f"Application folder not found: {app_dir}")
    data = build_brief(app_dir, stage=args.stage, root=args.root)
    out = app_dir / f"interview-prep-{data['stage']}.md"
    out.write_text(render_brief_md(data), encoding="utf-8")
    if args.json:
        print(json.dumps({"written": str(out), "version_hash": data["version_hash"], "divergence_overlap": len(data["divergence_overlap"])}, indent=2))
    else:
        print(f"[CONSISTENCY BRIEF] Wrote {out} (hash={data['version_hash']}, divergence_overlap={len(data['divergence_overlap'])})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
