#!/usr/bin/env python3
"""Workday / ATS Application Form Answers, Preflight & PDF Metadata Hygiene Audit.

Generates structured Workday-compatible `sections[]` + `rules[]` payloads, a copy-paste
sheet with character-counted answers (`workday-paste.md`), and a 7-stage pre-submission
checklist (`submit-preflight.md`) with a PyMuPDF PDF metadata hygiene audit.

Safety invariants enforced in code:
  1. `owner = "user"` lock on all legal, work-authorization, sponsorship, EEO/voluntary
     disclosure, relocation, and attestation questions (never auto-filled or guessed).
  2. Lane 2B Certified Form Guard: non-`[PROD]` (`[RETRO-ARCH]`/`[SCENARIO]`/`[LAB]`)
     claims are stripped from certified Workday `My Experience` blocks and flagged loudly
     in `submit-preflight.md`.
  3. Zero AI tells / em dashes in drafted open-ended answers (checked via wording_check.py).
  4. Never submits forms or contacts employers. Drafts and audits local files only.

Usage:
  python tools/workday_answers.py init-profile [--out 01-career-facts/application-profile.json]
  python tools/workday_answers.py build <app_slug_or_dir> [--profile <path>] [--lane verified|positioning-lab|sandbox-architect]
  python tools/workday_answers.py audit-pdf <resume.pdf>
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import re
import shutil
import sys
import tomllib
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import wording_check as wc  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_PROFILE = ROOT / "01-career-facts" / "application-profile.json"
EXAMPLE_PROFILE = ROOT / "templates" / "application-profile.example.json"

USER_OWNED_TOPICS = {
    "authorized_to_work",
    "require_sponsorship",
    "eeo_gender",
    "eeo_ethnicity",
    "veteran_status",
    "disability_status",
    "criminal_history",
    "worked_here_before",
    "non_compete",
    "security_clearance",
    "salary_expectation",
    "notice_period",
    "relocation",
}

NON_PROD_TAG_RE = re.compile(r"\[(?:RETRO-ARCH|SCENARIO|LAB|DIVERGENCE)\]", re.I)
INTERNAL_PATH_RE = re.compile(r"(?:[A-Za-z]:\\Users\\|/Users/|/home/|03-applications/|04-playbooks/)", re.I)
SUSPECT_META_RE = re.compile(r"\b(?:draft|sandbox|retro-arch|claude|gemini|gpt|chatgpt|ai-generated|unverified)\b", re.I)


def _resolve_app_dir(app_arg: str) -> Path:
    p = Path(app_arg)
    if p.exists():
        return p
    return ROOT / "03-applications" / app_arg


def detect_lane(app_dir: Path, explicit_lane: str = "") -> str:
    if explicit_lane:
        return explicit_lane
    meta_p = app_dir / "resume-meta.json"
    if meta_p.exists():
        try:
            lane = json.loads(meta_p.read_text(encoding="utf-8")).get("lane")
            if lane:
                return str(lane)
        except Exception:
            pass
    ov_p = app_dir / "overrides.toml"
    if ov_p.exists():
        try:
            lane = tomllib.loads(ov_p.read_text(encoding="utf-8")).get("lane")
            if lane:
                return str(lane)
        except Exception:
            pass
    tex_p = app_dir / "resume.tex"
    if tex_p.exists():
        head = tex_p.read_text(encoding="utf-8", errors="replace")[:1000]
        m = re.search(r"(?mi)^%\s*Lane:\s*([\w-]+)", head)
        if m:
            return m.group(1).strip()
    if (app_dir / "defense-packet.md").exists():
        return "sandbox-architect"
    return "verified"


def strip_non_prod_claims(text: str) -> tuple[str, list[str]]:
    """Strip any sentences tagged [RETRO-ARCH], [SCENARIO], [LAB], or [DIVERGENCE]."""
    stripped: list[str] = []
    kept: list[str] = []
    # Split on sentence boundaries or newlines conservatively
    chunks = re.split(r"(?<=[.!?])\s+|\n+", text.strip())
    for ch in chunks:
        if not ch.strip():
            continue
        if NON_PROD_TAG_RE.search(ch):
            stripped.append(ch.strip())
        else:
            kept.append(ch.strip())
    return " ".join(kept).strip(), stripped


def audit_pdf_metadata(pdf_path: Path) -> dict:
    """Inspect PDF metadata and extractable text sanity via PyMuPDF."""
    if not pdf_path.exists():
        return {"exists": False, "path": str(pdf_path), "ok": False, "issues": ["PDF file does not exist"]}
    try:
        import pymupdf as fitz
    except ImportError:
        try:
            import fitz
        except ImportError:
            return {
                "exists": True,
                "path": str(pdf_path),
                "ok": False,
                "issues": ["PyMuPDF not installed; cannot audit PDF metadata"],
            }

    issues: list[str] = []
    meta_out: dict[str, str] = {}
    pages = 0
    text_len = 0
    with fitz.open(pdf_path) as doc:
        pages = doc.page_count
        meta = doc.metadata or {}
        for k in ("title", "author", "subject", "keywords", "creator", "producer"):
            val = str(meta.get(k) or "").strip()
            meta_out[k] = val
            if val and INTERNAL_PATH_RE.search(val):
                issues.append(f"PDF metadata '{k}' leaks local path: {val}")
            if val and SUSPECT_META_RE.search(val):
                issues.append(f"PDF metadata '{k}' contains draft/internal/AI term: {val}")
        full_text = "\n".join(pg.get_text("text") for pg in doc)
        text_len = len(full_text.strip())
        if text_len < 150:
            issues.append(f"PDF text layer is unexpectedly short ({text_len} chars); may be image-only")
        if NON_PROD_TAG_RE.search(full_text):
            issues.append("PDF text layer contains raw provenance tag ([RETRO-ARCH]/[SCENARIO]/[LAB])")
        for g in wc.glyph_issues(full_text):
            issues.append(f"Glyph issue: {g}")

    return {
        "exists": True,
        "path": str(pdf_path),
        "pages": pages,
        "text_chars": text_len,
        "metadata": meta_out,
        "issues": issues,
        "ok": len(issues) == 0,
    }


def _check_answer_wording(label: str, text: str) -> list[str]:
    found: list[str] = []
    tells = wc.tells(text)
    shapes = wc.constructions(text)
    if tells:
        found.append(f"{label}: AI tells ({', '.join(tells)})")
    if shapes:
        found.append(f"{label}: overused sentence shapes ({', '.join(shapes)})")
    if wc.EM_DASH in text:
        found.append(f"{label}: contains em dash")
    return found


def build_workday_payload(
    app_dir: Path,
    profile: dict,
    lane: str = "verified",
) -> dict:
    """Build Workday sections[] + rules[] JSON structure with safety guards."""
    cand = profile.get("candidate", {})
    addr = cand.get("address", {})
    links = cand.get("links", {})
    employers = profile.get("employers", [])
    education = profile.get("education", [])
    languages = profile.get("languages", [])
    skills = list(profile.get("skill_names", []))
    questions = profile.get("questions", {})

    slug = app_dir.name
    company = slug.split("_")[0].replace("-", " ").title()
    role = slug.split("_", 1)[1].replace("-", " ").title() if "_" in slug else "Software Engineer"

    lane2b_warnings: list[str] = []
    if lane == "sandbox-architect":
        lane2b_warnings.append(
            "Lane 2B (sandbox-architect) detected: non-[PROD] claims are excluded from certified Workday "
            "employment history. Review every field manually before signing any employer attestation."
        )

    # Certified experience entries (always stripped of non-[PROD] tags)
    exp_entries: list[dict] = []
    wording_flags: list[str] = []
    for emp in employers:
        raw_summary = str(emp.get("certified_summary", "")).strip()
        clean_summary, stripped = strip_non_prod_claims(raw_summary)
        if stripped:
            lane2b_warnings.append(
                f"Stripped {len(stripped)} non-[PROD] sentence(s) from certified summary for "
                f"{emp.get('display_name', 'Employer')}."
            )
        wording_flags.extend(_check_answer_wording(f"Experience ({emp.get('display_name', '')})", clean_summary))
        exp_entries.append({
            "legal_entity": emp.get("legal_entity") or emp.get("display_name", ""),
            "display_name": emp.get("display_name", ""),
            "title": emp.get("title", ""),
            "location": emp.get("location", ""),
            "start_date": emp.get("start_date", ""),
            "end_date": emp.get("end_date", ""),
            "current": bool(emp.get("current", False)),
            "summary": clean_summary,
            "summary_chars": len(clean_summary),
            "fact_ids": emp.get("fact_ids", []),
            "owner": "assistant-draft",
        })

    # Application Questions with strict owner="user" lock
    app_questions: list[dict] = []
    for key, qobj in questions.items():
        if isinstance(qobj, dict):
            val = str(qobj.get("value", ""))
            declared_owner = str(qobj.get("owner", "user"))
            note = str(qobj.get("note", ""))
        else:
            val = str(qobj)
            declared_owner = "user"
            note = ""
        # Enforce owner="user" unconditionally for protected legal/knockout topics
        enforced_owner = "user" if key in USER_OWNED_TOPICS else declared_owner
        app_questions.append({
            "id": key,
            "owner": enforced_owner,
            "autofill": False if enforced_owner == "user" else True,
            "value": val,
            "note": note or ("Candidate must verify and click personally." if enforced_owner == "user" else ""),
        })

    # Drafted short open-ended snippets (strictly factual, zero AI tells)
    why_company = (
        f"I am applying for the {role} role at {company} because the team's engineering focus matches my "
        f"production background building reliable backend systems, clean APIs, and automated operational workflows."
    )
    wording_flags.extend(_check_answer_wording("Why This Role", why_company))

    sections = [
        {
            "id": "my_information",
            "title": "My Information",
            "fields": {
                "legal_first_name": cand.get("legal_first_name", ""),
                "legal_last_name": cand.get("legal_last_name", ""),
                "email": cand.get("email", ""),
                "phone": cand.get("phone", ""),
                "address": addr,
                "links": links,
                "how_did_you_hear": questions.get("how_did_you_hear", {}).get("value", "Company Career Site")
                if isinstance(questions.get("how_did_you_hear"), dict)
                else str(questions.get("how_did_you_hear", "Company Career Site")),
            },
        },
        {
            "id": "my_experience",
            "title": "My Experience",
            "work_experience": exp_entries,
            "education": education,
            "languages": languages,
            "skills": skills,
        },
        {
            "id": "application_questions",
            "title": "Application Questions",
            "questions": app_questions,
            "short_answers": [
                {
                    "id": "why_this_role",
                    "prompt": f"Why are you interested in {company} / {role}?",
                    "answer": why_company,
                    "chars": len(why_company),
                    "recommended_max_chars": 500,
                    "owner": "assistant-draft",
                }
            ],
        },
        {
            "id": "voluntary_disclosures",
            "title": "Voluntary Disclosures & Self Identify",
            "owner": "user",
            "autofill": False,
            "note": "Always completed directly by the candidate. Never pre-filled or guessed by an assistant.",
        },
        {
            "id": "review_and_submit",
            "title": "Review & Attestation",
            "owner": "user",
            "autofill": False,
            "note": "Candidate reviews all legal entity names, dates, PDF attachment, and clicks Submit personally.",
        },
    ]

    rules = [
        {"id": "R-USER-OWNER", "rule": "All legal, authorization, sponsorship, EEO, and attestation fields have owner='user' and autofill=false."},
        {"id": "R-CERTIFIED-PROD-ONLY", "rule": "Workday My Experience only carries confirmed [PROD] employment history; Lane 2B sandbox blocks are stripped."},
        {"id": "R-NO-AUTO-SUBMIT", "rule": "Assistant never submits forms, clicks final submit buttons, or signs attestations."},
        {"id": "R-LEGAL-ENTITY-DATES", "rule": "Use exact legal entity names and YYYY-MM start/end dates matching background-check records."},
    ]

    return {
        "schema_version": 2,
        "generated_at": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "application": slug,
        "company": company,
        "role": role,
        "lane": lane,
        "lane2b_guard_warnings": lane2b_warnings,
        "wording_flags": wording_flags,
        "rules": rules,
        "sections": sections,
    }


def render_paste_md(payload: dict) -> str:
    lines = [
        f"# Workday Copy-Paste Sheet: `{payload['application']}`",
        "",
        f"- **Lane:** `{payload['lane']}` | **Generated:** `{payload['generated_at']}`",
        "- **Rule:** Review every `owner=user` field personally before clicking Submit.",
        "",
    ]
    if payload["lane2b_guard_warnings"]:
        lines.append("## Certified Form Guard Warnings")
        lines.append("")
        for w in payload["lane2b_guard_warnings"]:
            lines.append(f"- **WARNING:** {w}")
        lines.append("")

    sec_by_id = {s["id"]: s for s in payload["sections"]}
    info = sec_by_id["my_information"]["fields"]
    lines.extend([
        "## 1. My Information",
        "",
        f"- **Legal Name:** `{info.get('legal_first_name', '')} {info.get('legal_last_name', '')}`",
        f"- **Email:** `{info.get('email', '')}` | **Phone:** `{info.get('phone', '')}`",
        f"- **Links:** LinkedIn `{info.get('links', {}).get('linkedin', '')}` | GitHub `{info.get('links', {}).get('github', '')}`",
        "",
        "## 2. My Experience (Certified Employment History)",
        "",
    ])
    for exp in sec_by_id["my_experience"]["work_experience"]:
        lines.append(f"### {exp['title']} — {exp['legal_entity']} ({exp['start_date']} to {exp['end_date']})")
        lines.append(f"- **Location:** {exp['location']} | **Length:** `[{exp['summary_chars']} / 2000 chars]`")
        lines.append("")
        lines.append(f"> {exp['summary']}")
        lines.append("")

    lines.append("## 3. Application Questions (`owner=user` Lock)")
    lines.append("")
    lines.append("| Question ID | Owner | Autofill | Value / Action |")
    lines.append("| :--- | :--- | :--- | :--- |")
    for q in sec_by_id["application_questions"]["questions"]:
        lines.append(f"| `{q['id']}` | `{q['owner']}` | `{q['autofill']}` | {q['value']} |")
    lines.append("")

    lines.append("## 4. Short Answer Snippets (Char-Counted)")
    lines.append("")
    for sa in sec_by_id["application_questions"]["short_answers"]:
        lines.append(f"### {sa['prompt']} `[{sa['chars']} / {sa['recommended_max_chars']} chars]`")
        lines.append("")
        lines.append(f"> {sa['answer']}")
        lines.append("")
    return "\n".join(lines)


def build_preflight(app_dir: Path, payload: dict) -> dict:
    """Run 7-stage submission preflight including PDF metadata hygiene audit."""
    pdf_audit = audit_pdf_metadata(app_dir / "resume.pdf")
    cover_pdf = app_dir / "cover-letter.pdf"
    cover_audit = audit_pdf_metadata(cover_pdf) if cover_pdf.exists() else None
    has_posting = (app_dir / "posting.md").exists() or (app_dir / "jd.txt").exists()
    has_fit = (app_dir / "fit-analysis.md").exists()
    has_check = (app_dir / "resume-check.md").exists()
    user_owned_count = sum(
        1 for q in payload["sections"][2]["questions"] if q.get("owner") == "user" and not q.get("autofill")
    )

    stages = [
        {"stage": 1, "name": "Posting archived locally", "ok": has_posting, "detail": "posting.md / jd.txt present" if has_posting else "Missing posting.md"},
        {"stage": 2, "name": "Fit analysis & Cannot claim list", "ok": has_fit, "detail": "fit-analysis.md present" if has_fit else "Missing fit-analysis.md"},
        {"stage": 3, "name": "Resume checker report", "ok": has_check, "detail": "resume-check.md present" if has_check else "Run resume_check.py"},
        {"stage": 4, "name": "Resume PDF metadata hygiene", "ok": pdf_audit["ok"], "detail": "Clean PDF metadata & text layer" if pdf_audit["ok"] else "; ".join(pdf_audit["issues"])},
        {"stage": 5, "name": "Certified Form Guard (Lane 2B check)", "ok": len(payload["lane2b_guard_warnings"]) == 0, "detail": "Clean Lane 1/2A certified employment data" if not payload["lane2b_guard_warnings"] else "; ".join(payload["lane2b_guard_warnings"])},
        {"stage": 6, "name": "Wording check (zero AI tells / em dashes)", "ok": len(payload["wording_flags"]) == 0, "detail": "Clean plain voice" if not payload["wording_flags"] else "; ".join(payload["wording_flags"])},
        {"stage": 7, "name": "User-owned legal/sponsorship lock", "ok": user_owned_count > 0, "detail": f"{user_owned_count} legal/knockout question(s) locked to owner='user'"},
    ]
    if cover_audit is not None:
        stages.append({
            "stage": 8,
            "name": "Cover letter PDF metadata hygiene",
            "ok": cover_audit["ok"],
            "detail": "Clean cover letter PDF" if cover_audit["ok"] else "; ".join(cover_audit["issues"]),
        })

    all_ok = all(s["ok"] for s in stages)
    return {
        "application": app_dir.name,
        "lane": payload["lane"],
        "ready": all_ok,
        "stages": stages,
        "resume_pdf_audit": pdf_audit,
        "cover_pdf_audit": cover_audit,
    }


def render_preflight_md(pf: dict) -> str:
    lines = [
        f"# Submission Preflight: `{pf['application']}`",
        "",
        f"- **Lane:** `{pf['lane']}` | **Ready to Submit:** `{'YES' if pf['ready'] else 'REVIEW REQUIRED'}`",
        "",
        "| Stage | Check | Status | Detail |",
        "| :---: | :--- | :---: | :--- |",
    ]
    for st in pf["stages"]:
        badge = "PASS" if st["ok"] else "WARN"
        lines.append(f"| {st['stage']} | {st['name']} | `{badge}` | {st['detail']} |")
    lines.append("")
    return "\n".join(lines)


def run_build(app_dir: Path, profile_path: Path, explicit_lane: str = "") -> dict:
    if not profile_path.exists():
        raise FileNotFoundError(
            f"Application profile not found at {profile_path}. "
            f"Run `python tools/workday_answers.py init-profile` or pass --profile."
        )
    profile = json.loads(profile_path.read_text(encoding="utf-8"))
    lane = detect_lane(app_dir, explicit_lane)
    app_dir.mkdir(parents=True, exist_ok=True)
    payload = build_workday_payload(app_dir, profile, lane=lane)
    pf = build_preflight(app_dir, payload)

    ans_p = app_dir / "workday-answers.json"
    paste_p = app_dir / "workday-paste.md"
    pf_p = app_dir / "submit-preflight.md"
    ans_p.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    paste_p.write_text(render_paste_md(payload), encoding="utf-8")
    pf_p.write_text(render_preflight_md(pf), encoding="utf-8")
    return {
        "application": app_dir.name,
        "lane": lane,
        "answers_json": str(ans_p),
        "paste_md": str(paste_p),
        "preflight_md": str(pf_p),
        "preflight": pf,
    }


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Workday form answers, preflight & PDF metadata hygiene audit")
    sub = ap.add_subparsers(dest="cmd", required=True)

    p_init = sub.add_parser("init-profile", help="Copy fictional starter application-profile.example.json")
    p_init.add_argument("--out", default=str(DEFAULT_PROFILE))

    p_bld = sub.add_parser("build", help="Generate workday-answers.json, workday-paste.md & submit-preflight.md")
    p_bld.add_argument("app", help="Application slug or folder path")
    p_bld.add_argument("--profile", default=str(DEFAULT_PROFILE))
    p_bld.add_argument("--lane", default="", choices=["", "verified", "positioning-lab", "sandbox-architect"])

    p_pdf = sub.add_parser("audit-pdf", help="Audit PDF metadata hygiene & extractable text layer")
    p_pdf.add_argument("pdf", help="Path to PDF file")

    args = ap.parse_args(argv)
    if args.cmd == "init-profile":
        out = Path(args.out)
        out.parent.mkdir(parents=True, exist_ok=True)
        if not out.exists():
            shutil.copy2(EXAMPLE_PROFILE, out)
            print(json.dumps({"created": str(out), "status": "ok"}, indent=2))
        else:
            print(json.dumps({"path": str(out), "status": "exists"}, indent=2))
        return 0

    if args.cmd == "build":
        res = run_build(_resolve_app_dir(args.app), Path(args.profile), explicit_lane=args.lane)
        print(json.dumps(res, indent=2))
        return 0

    if args.cmd == "audit-pdf":
        res = audit_pdf_metadata(Path(args.pdf))
        print(json.dumps(res, indent=2))
        return 0 if res["ok"] else 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
