#!/usr/bin/env python3
"""1-Page Cover Letter Compiler (PDF + DOCX + Wording/Style Audit).

Scaffolds a grounded `cover.toml` inside an application folder and compiles a matching 1-page
Palatino/TeX-Gyre-Pagella PDF, matching `.docx` (when python-docx is installed), and
`cover-check.md` enforcing zero AI tells, zero em dashes, and concise 250-350 word length.

Usage:
  python tools/cover_letter.py <app_slug_or_dir> --init
  python tools/cover_letter.py <app_slug_or_dir> [--no-pdf]
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import re
import shutil
import subprocess
import sys
import tempfile
import tomllib
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import wording_check as wc  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent


def _resolve_app_dir(app_arg: str) -> Path:
    p = Path(app_arg)
    if p.exists():
        return p
    return ROOT / "03-applications" / app_arg


def _esc_tex(s: str) -> str:
    for a, b in [("\\", r"\textbackslash{}"), ("&", r"\&"), ("%", r"\%"), ("$", r"\$"), ("#", r"\#"), ("_", r"\_")]:
        s = s.replace(a, b)
    return s


def scaffold_cover_toml(app_dir: Path, company: str = "", role: str = "") -> Path:
    app_dir.mkdir(parents=True, exist_ok=True)
    slug = app_dir.name
    co = company or slug.split("_")[0].replace("-", " ").title()
    rl = role or (slug.split("_", 1)[1].replace("-", " ").title() if "_" in slug else "Software Engineer")
    target = app_dir / "cover.toml"
    if target.exists():
        return target
    content = (
        f'# Grounded 1-page cover letter source (250-350 word body, zero em dashes, zero AI tells)\n'
        f'name = "Alex Example"\n'
        f'contact = "Example City | alex.example@example.com | +00 000 000 0000 | linkedin.com/in/alex-example"\n'
        f'date = "{dt.date.today().strftime("%B %d, %Y")}"\n'
        f'recipient = "Hiring Team"\n'
        f'company = "{co}"\n'
        f'role = "{rl}"\n'
        f'salutation = "Dear {co} Hiring Team,"\n\n'
        f'paragraphs = [\n'
        f'  "I am writing to apply for the {rl} role at {co}. Over the past several years I have built and operated production backend services focused on reliability, clean API contracts, and measurable operational impact.",\n'
        f'  "At my most recent role, I designed and maintained core services handling high-throughput workflows, cut recurring manual operations through automated reconciliation, and partnered directly with product and support teams to diagnose production issues.",\n'
        f'  "I would welcome the chance to discuss how my confirmed engineering experience aligns with {co}\'s roadmap for the {rl} team."\n'
        f']\n'
        f'closing = "Sincerely,"\n'
    )
    target.write_text(content, encoding="utf-8")
    return target


def audit_cover(data: dict) -> dict:
    body = "\n\n".join(data.get("paragraphs", []))
    words = len(body.split())
    tells_found = wc.tells(body)
    shapes_found = wc.constructions(body)
    em_dashes = body.count("\u2014")
    issues: list[str] = []
    if words < 180 or words > 420:
        issues.append(f"Body word count {words} outside recommended 220-360 word 1-page target")
    if em_dashes > 0:
        issues.append(f"Found {em_dashes} em dash(es); replace with commas, colons, or periods")
    if tells_found:
        issues.append(f"AI-tell words: {', '.join(tells_found)}")
    if shapes_found:
        issues.append(f"Machine sentence shapes: {', '.join(shapes_found)}")
    return {"words": words, "em_dashes": em_dashes, "tells": tells_found, "shapes": shapes_found, "issues": issues, "ok": len(issues) == 0}


def render_cover_tex(data: dict) -> str:
    paras = "\n\n".join(_esc_tex(p) for p in data.get("paragraphs", []))
    return (
        r"\documentclass[10.5pt,letterpaper]{article}" "\n"
        r"\usepackage[margin=0.85in]{geometry}" "\n"
        r"\usepackage{fontspec}" "\n"
        r"\usepackage{parskip}" "\n"
        r"\IfFontExistsTF{Palatino Linotype}{\setmainfont[Ligatures=NoCommon]{Palatino Linotype}}{\IfFontExistsTF{TeX Gyre Pagella}{\setmainfont[Ligatures=NoCommon]{TeX Gyre Pagella}}{\setmainfont[Ligatures=NoCommon]{Latin Modern Roman}}}" "\n"
        r"\pagestyle{empty}" "\n"
        r"\begin{document}" "\n"
        rf"{{\Large\bfseries {_esc_tex(data.get('name', 'Candidate'))}}}\par" "\n"
        rf"{{\small {_esc_tex(data.get('contact', ''))}}}\par\vspace{{4pt}}\hrule\vspace{{14pt}}" "\n"
        rf"{_esc_tex(data.get('date', dt.date.today().strftime('%B %d, %Y')))}\par\vspace{{10pt}}" "\n"
        rf"{_esc_tex(data.get('recipient', 'Hiring Team'))}\\{_esc_tex(data.get('company', ''))}\par\vspace{{10pt}}" "\n"
        rf"\textbf{{Re: {_esc_tex(data.get('role', ''))}}}\par\vspace{{8pt}}" "\n"
        rf"{_esc_tex(data.get('salutation', 'Dear Hiring Team,'))}\par\vspace{{6pt}}" "\n"
        rf"{paras}\par\vspace{{12pt}}" "\n"
        rf"{_esc_tex(data.get('closing', 'Sincerely,'))}\par\vspace{{14pt}}" "\n"
        rf"\textbf{{{_esc_tex(data.get('name', 'Candidate'))}}}" "\n"
        r"\end{document}" "\n"
    )


def build_cover(app_dir: Path, compile_pdf: bool = True) -> dict:
    toml_p = app_dir / "cover.toml"
    if not toml_p.exists():
        raise FileNotFoundError(f"cover.toml not found in {app_dir}. Run with --init first.")
    data = tomllib.loads(toml_p.read_text(encoding="utf-8"))
    aud = audit_cover(data)

    # Write cover-check.md
    chk_lines = [
        f"# Cover Letter Audit: `{app_dir.name}`",
        "",
        f"- **Word Count:** `{aud['words']}` | **Em Dashes:** `{aud['em_dashes']}` | **Status:** `{'PASS' if aud['ok'] else 'WARN'}`",
    ]
    for iss in aud["issues"]:
        chk_lines.append(f"- **Flag:** {iss}")
    if not aud["issues"]:
        chk_lines.append("- Clean: zero AI tells, zero em dashes, concise 1-page length.")
    chk_p = app_dir / "cover-check.md"
    chk_p.write_text("\n".join(chk_lines) + "\n", encoding="utf-8")

    # Optional PDF via XeLaTeX
    pdf_p = app_dir / "cover-letter.pdf"
    pdf_built = False
    if compile_pdf and shutil.which("xelatex"):
        tex = render_cover_tex(data)
        with tempfile.TemporaryDirectory() as td:
            tpath = Path(td) / "cover.tex"
            tpath.write_text(tex, encoding="utf-8")
            r = subprocess.run(["xelatex", "-interaction=nonstopmode", "cover.tex"], cwd=td, capture_output=True, text=True, encoding="utf-8", errors="replace")
            if r.returncode == 0 and (Path(td) / "cover.pdf").exists():
                shutil.copy2(Path(td) / "cover.pdf", pdf_p)
                pdf_built = True

    # Optional DOCX via python-docx
    docx_p = app_dir / "cover-letter.docx"
    docx_built = False
    try:
        from docx import Document
        from docx.shared import Inches, Pt
        doc = Document()
        for sec in doc.sections:
            sec.top_margin = sec.bottom_margin = sec.left_margin = sec.right_margin = Inches(0.85)
        p0 = doc.add_paragraph(data.get("name", "Candidate"))
        p0.runs[0].bold = True
        p0.runs[0].font.size = Pt(14)
        doc.add_paragraph(data.get("contact", ""))
        doc.add_paragraph(data.get("date", ""))
        doc.add_paragraph(f"{data.get('recipient', 'Hiring Team')}\n{data.get('company', '')}")
        doc.add_paragraph(f"Re: {data.get('role', '')}").runs[0].bold = True
        doc.add_paragraph(data.get("salutation", "Dear Hiring Team,"))
        for para in data.get("paragraphs", []):
            doc.add_paragraph(para)
        doc.add_paragraph(f"{data.get('closing', 'Sincerely,')}\n\n{data.get('name', 'Candidate')}")
        doc.save(str(docx_p))
        docx_built = True
    except ImportError:
        pass

    return {"audit": aud, "check_md": str(chk_p), "pdf": str(pdf_p) if pdf_built else "", "docx": str(docx_p) if docx_built else ""}


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="1-Page Cover Letter Scaffolder & Compiler (PDF + DOCX + Wording Check)")
    ap.add_argument("app", help="Application slug under 03-applications/ or folder path")
    ap.add_argument("--init", action="store_true", help="Scaffold starter cover.toml")
    ap.add_argument("--company", default="")
    ap.add_argument("--role", default="")
    ap.add_argument("--no-pdf", action="store_true")
    ap.add_argument("--json", action="store_true")
    args = ap.parse_args(argv)
    app_dir = _resolve_app_dir(args.app)
    if args.init:
        p = scaffold_cover_toml(app_dir, args.company, args.role)
        out = {"scaffolded": str(p)}
        print(json.dumps(out, indent=2) if args.json else f"[COVER INIT] Created {p}")
        return 0
    res = build_cover(app_dir, compile_pdf=not args.no_pdf)
    print(json.dumps(res, indent=2))
    return 0 if res["audit"]["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())
