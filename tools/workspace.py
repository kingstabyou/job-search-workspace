#!/usr/bin/env python3
"""Unified Setup Doctor, Privacy Initializer & Task Router (`tools/workspace.py`).

Helps any new user (running Claude Code, Gemini CLI / Antigravity, or both) verify their
environment, initialize `.privacy-terms`, and route tasks to the exact tool or lane.

Usage:
  python tools/workspace.py doctor                         Check Python, PyMuPDF, LaTeX, docx, Bun, hooks & privacy
  python tools/workspace.py init-privacy --terms "A,B,C"   Create git-ignored .privacy-terms (never commits personal data)
  python tools/workspace.py which "<task description>"     Recommend exact command, skill & lane (or dual-agent split)
"""
from __future__ import annotations

import argparse
import importlib.util
import json
import platform
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

ROUTING_RULES: list[tuple[str, list[str], str, str]] = [
    (
        "Onboarding & Canonical Facts (Lane 1 Truth)",
        ["onboard", "fact", "ledger", "knowledge base", "kb", "star story", "confirm"],
        "Start or update your confirmed career facts and STAR-L story inventory.",
        "Run `/onboard` (Claude) or follow `.claude/skills/onboard/SKILL.md` (Gemini); verify with `python tools/evidence_scan.py check`.",
    ),
    (
        "Job Search, Scraping & Sponsorship Gates",
        ["scrape", "harvest", "job board", "linkedin", "indeed", "workday board", "lmia", "sponsor", "visa", "permit"],
        "Discover public postings legally, score sponsorship/permit gates, and triage your queue.",
        "Run `/market-setup` -> `/scrape` -> `/rank`, or `python tools/sponsorship.py lookup \"<Company>\" --registry 07-markets/<cc>/sponsors.json`.",
    ),
    (
        "Resume Compilation, Templates, DOCX & Cover Letters",
        ["resume", "pdf", "docx", "word", "harvard", "executive", "jake", "deedy", "europass", "cover letter", "template", "ats"],
        "Compile 1-page ATS-native PDF + DOCX resumes, check OpenResume fusion, and build cover letters.",
        "Run `python tools/build_resume.py` (or `tools/compile_toml.py`), `tools/docx_export.py`, `tools/cover_letter.py`, and `tools/resume_check.py`.",
    ),
    (
        "Opt-In Positioning (Lane 2A/2B) & Retro-Architecture",
        ["kubernetes", "k8s", "kafka", "aws", "terraform", "redis", "retro", "sandbox", "positioning", "defense packet", "twin lab", "scenario"],
        "Build Staff-level Retro-Architecture playbooks, Twin Lab specs, and Pre-Interview Defense Packets (framework/three-lanes.md).",
        "Use `retro-architect` or `scenario-studio` skill (`python tools/retro_engine.py scaffold-retro <slug> --tech <Tech>`).",
    ),
    (
        "Interview Dojo, 12 Offline Decks, SD Cases & Consistency Brief",
        ["interview", "dojo", "quiz", "drill", "mock", "system design", "war room", "incident", "study", "deck", "consistency brief", "prep"],
        "Drill 12 offline decks, 152 practice Qs, timed 100-pt SD cases, 5 Sev-1 War Rooms, and your Submitted-PDF Consistency Brief.",
        "Run `python tools/dojo.py quiz`, `tools/dojo.py case CASE-01`, `tools/prep_brief.py <app> --stage tech`, or open `09-dashboard/dashboard.html`.",
    ),
    (
        "Workday Form Answers, Preflight & Application Outcomes",
        ["workday", "preflight", "submit", "apply", "outcome", "follow-up", "followup", "rejected", "offer"],
        "Generate Workday sections[] answers, copy-paste sheets, PDF metadata audits, and post-send outcome sweeps.",
        "Run `python tools/workday_answers.py build <app>`, `python tools/pipeline.py next <app>`, or `/outcome`.",
    ),
    (
        "Offline Dashboard, System Atlas & Optional Dual-Agent Sync",
        ["dashboard", "atlas", "map", "sync", "inbox", "dual", "claude", "gemini", "graduate", "portfolio"],
        "Refresh the 6-tab offline Command Center, check System Atlas loose ends, or sync Claude <-> Gemini envelopes.",
        "Run `python tools/dashboard.py`, `python tools/atlas.py --check`, or `python tools/sync_bridge.py status`.",
    ),
]


def _has_module(mod: str) -> bool:
    return importlib.util.find_spec(mod) is not None


def _git_hooks_path(root: Path) -> str:
    try:
        r = subprocess.run(["git", "-C", str(root), "config", "--get", "core.hooksPath"], capture_output=True, text=True, timeout=5)
        return r.stdout.strip() if r.returncode == 0 else ""
    except Exception:
        return ""


def run_doctor(root: Path = ROOT) -> dict:
    py_ver = platform.python_version()
    py_ok = sys.version_info >= (3, 11)
    checks = [
        {"name": "Python >= 3.11", "ok": py_ok, "required": True, "detail": py_ver, "hint": "Install Python 3.11+ from python.org"},
        {"name": "PyMuPDF (pymupdf/fitz)", "ok": _has_module("pymupdf") or _has_module("fitz"), "required": True, "detail": "PDF text/OpenResume/metadata check", "hint": "pip install pymupdf"},
        {"name": "python-docx", "ok": _has_module("docx"), "required": False, "detail": "Native .docx resume & cover letter export", "hint": "pip install python-docx"},
        {"name": "XeLaTeX (MiKTeX / TeX Live / MacTeX)", "ok": shutil.which("xelatex") is not None, "required": True, "detail": shutil.which("xelatex") or "not found", "hint": "Install MiKTeX (Windows), MacTeX (macOS), or texlive-xetex (Linux)"},
        {"name": "LuaLaTeX (optional, for Europass CV)", "ok": shutil.which("lualatex") is not None, "required": False, "detail": shutil.which("lualatex") or "not found", "hint": "Included with MiKTeX/TeX Live"},
        {"name": "Bun (optional, for job-board CLIs)", "ok": shutil.which("bun") is not None, "required": False, "detail": shutil.which("bun") or "not found", "hint": "Install from bun.sh if running /scrape"},
        {"name": "pdftotext (optional, secondary PDF parity)", "ok": shutil.which("pdftotext") is not None, "required": False, "detail": shutil.which("pdftotext") or "not found", "hint": "Install Poppler utils (optional; PyMuPDF works standalone)"},
        {"name": "Git hooks (core.hooksPath=hooks)", "ok": _git_hooks_path(root) == "hooks", "required": False, "detail": _git_hooks_path(root) or "not configured", "hint": "Run: git config core.hooksPath hooks"},
        {"name": "Local .privacy-terms configured", "ok": (root / ".privacy-terms").exists(), "required": False, "detail": "present" if (root / ".privacy-terms").exists() else "missing", "hint": "Run: python tools/workspace.py init-privacy --terms \"Your Name,Your Employer,Your City\""},
    ]
    req_ok = all(c["ok"] for c in checks if c["required"])
    return {"ok": req_ok, "platform": platform.system(), "checks": checks}


def init_privacy_terms(terms: list[str], root: Path = ROOT, overwrite: bool = False) -> Path:
    target = root / ".privacy-terms"
    existing: list[str] = []
    if target.exists() and not overwrite:
        existing = [ln.strip() for ln in target.read_text(encoding="utf-8").splitlines() if ln.strip() and not ln.strip().startswith("#")]
    merged = list(dict.fromkeys(existing + [t.strip() for t in terms if t.strip()]))
    lines = [
        "# Local personal terms blocked from git commits by tools/privacy_check.py (git-ignored).",
        "# One term per line (case-insensitive whole-word). Prefix short acronyms with `cs:` for case-sensitive match.",
        "",
        *merged,
    ]
    target.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return target


def route_task(query: str) -> dict:
    low = (query or "").lower().strip()
    if not low:
        return {
            "area": "Quick Start",
            "why": "Works standalone in either Claude Code (CLAUDE.md) or Gemini/Antigravity (GEMINI.md).",
            "next": "Run `python tools/workspace.py doctor`, then `/onboard` or open `09-dashboard/dashboard.html`.",
            "matched": [],
        }
    best = None
    for rule in ROUTING_RULES:
        hits = [kw for kw in rule[1] if kw in low]
        if hits and (best is None or len(hits) > best[0]):
            best = (len(hits), rule, hits)
    if best:
        _, rule, hits = best
        return {"area": rule[0], "why": rule[2], "next": rule[3], "matched": hits}
    return {
        "area": "General Workspace Workflow",
        "why": "Check the interactive 25-intent finder in `09-dashboard/dashboard.html` (Tab 6: System Atlas) or `docs/USAGE.md`.",
        "next": "Run `python tools/dashboard.py` or `python tools/atlas.py --check`.",
        "matched": [],
    }


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Job Search Workspace Doctor, Privacy Wizard & Router")
    ap.add_argument("--root", type=Path, default=ROOT)
    ap.add_argument("--json", action="store_true")
    sub = ap.add_subparsers(dest="cmd", required=True)

    sub.add_parser("doctor", help="Check installed tools, Python packages, LaTeX, hooks & privacy")
    p_ip = sub.add_parser("init-privacy", help="Create or update git-ignored .privacy-terms")
    p_ip.add_argument("--terms", required=True, help="Comma-separated personal terms (e.g. 'Jane Doe,Acme Corp,Seattle')")
    p_ip.add_argument("--overwrite", action="store_true")

    p_wh = sub.add_parser("which", help="Route any plain-English task to the right tool/skill/lane")
    p_wh.add_argument("query", nargs="*")

    args = ap.parse_args(argv)
    if args.cmd == "doctor":
        res = run_doctor(args.root)
        if args.json:
            print(json.dumps(res, indent=2))
        else:
            print(f"=== Job Search Workspace Doctor ({res['platform']} | Core Ready: {'YES' if res['ok'] else 'MISSING REQUIRED'}) ===")
            for c in res["checks"]:
                tag = "OK  " if c["ok"] else ("FAIL" if c["required"] else "OPT ")
                print(f"  [{tag}] {c['name']:<40} {c['detail']}")
                if not c["ok"]:
                    print(f"         -> {c['hint']}")
        return 0 if res["ok"] else 1
    if args.cmd == "init-privacy":
        terms = [t.strip() for t in args.terms.split(",") if t.strip()]
        p = init_privacy_terms(terms, root=args.root, overwrite=args.overwrite)
        out = {"path": str(p), "terms_added": len(terms)}
        print(json.dumps(out, indent=2) if args.json else f"[PRIVACY] Updated {p} ({len(terms)} term(s) added; git-ignored)")
        return 0
    if args.cmd == "which":
        q = " ".join(args.query)
        res = route_task(q)
        if args.json:
            print(json.dumps(res, indent=2))
        else:
            print(f"Area: {res['area']}\nWhy:  {res['why']}\nNext: {res['next']}")
        return 0
    return 2


if __name__ == "__main__":
    sys.exit(main())
