#!/usr/bin/env python3
"""Optional Structured TOML Resume Compiler (PDF + DOCX + Lane 1/2A/2B Provenance Guard).

Lets candidates who prefer structured TOML data (`profile.toml`, `bullets.toml`, `projects.toml`)
compile ATS-native 1-page resumes across `harvard-serif`, `executive-slate`, and `jake-classic`
while preserving strict Lane 1 (`verified`) provenance enforcement and auto-generating
`defense-packet.md` for opt-in Lanes 2A (`positioning-lab`) and 2B (`sandbox-architect`).

Usage:
  python tools/compile_toml.py --source-dir 02-resume/source --out-dir 02-resume --template harvard-serif --lane verified
"""
from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import sys
import tempfile
import tomllib
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import docx_export  # noqa: E402
import retro_engine  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SUPPORTED_TEMPLATES = ("harvard-serif", "executive-slate", "jake-classic")


def _esc_tex(text: str) -> str:
    def _plain(chunk: str) -> str:
        chunk = chunk.replace("\\", r"\textbackslash{}").replace("&", r"\&").replace("%", r"\%").replace("$", r"\$").replace("#", r"\#").replace("_", r"\_").replace("~", r"\abt ")
        return chunk
    parts = re.split(r"(\*\*[^*]+\*\*)", text or "")
    out = []
    for p in parts:
        if p.startswith("**") and p.endswith("**"):
            out.append(r"\textbf{" + _plain(p[2:-2]) + "}")
        else:
            out.append(_plain(p))
    return "".join(out)


def resolve_toml_model(
    source_dir: Path,
    lane: str = "verified",
    headline: str = "",
    bullet_ids: list[str] | None = None,
    project_ids: list[str] | None = None,
    skills: list[dict] | None = None,
) -> dict:
    """Resolve TOML resume model with mechanical Lane 1 verified provenance guard."""
    if lane not in ("verified", "positioning-lab", "sandbox-architect"):
        raise ValueError(f"Unknown lane '{lane}'. Choose verified | positioning-lab | sandbox-architect.")
    prof = tomllib.loads((source_dir / "profile.toml").read_text(encoding="utf-8"))
    bullets_all = tomllib.loads((source_dir / "bullets.toml").read_text(encoding="utf-8")).get("bullet", [])
    projects_all = tomllib.loads((source_dir / "projects.toml").read_text(encoding="utf-8")).get("project", []) if (source_dir / "projects.toml").exists() else []

    by_bid = {b["id"]: b for b in bullets_all}
    by_pid = {p["id"]: p for p in projects_all}

    chosen_bullets = [by_bid[i] for i in bullet_ids] if bullet_ids else bullets_all
    chosen_projects = [by_pid[i] for i in project_ids] if project_ids else projects_all

    # Hard Lane 1 / Lane 2A provenance enforcement
    filtered_bullets: list[dict] = []
    for b in chosen_bullets:
        prov = b.get("provenance", "prod")
        if lane in ("verified", "positioning-lab") and prov not in ("prod", "lab"):
            if bullet_ids:
                raise ValueError(f"Lane '{lane}' forbids non-[PROD] employer bullet '{b['id']}' ({prov}). Switch to 'sandbox-architect' or drop it.")
            continue
        filtered_bullets.append(b)

    filtered_projects: list[dict] = []
    for p in chosen_projects:
        prov = p.get("provenance", "prod")
        if lane == "verified" and prov not in ("prod", "lab"):
            if project_ids:
                raise ValueError(f"Lane 'verified' forbids non-[PROD]/[LAB] project '{p['id']}' ({prov}).")
            continue
        filtered_projects.append(p)

    # Group bullets by employer
    emp_list: list[dict] = []
    for emp in prof.get("employer", []):
        eb = [b for b in filtered_bullets if b.get("employer") == emp["id"]]
        if eb:
            emp_list.append({**emp, "bullets": eb})

    idn = prof["identity"]
    contact_parts = [idn.get("location", ""), idn.get("email", ""), idn.get("phone", ""), idn.get("linkedin_label", ""), idn.get("github_label", "")]
    contact = " | ".join(x for x in contact_parts if x)

    return {
        "lane": lane,
        "name": idn.get("name", "Candidate"),
        "identity": idn,
        "headline": headline or "Software Engineer",
        "contact": contact,
        "experience": emp_list,
        "projects": filtered_projects,
        "skills": skills or [{"label": "Core Stack", "items": ["Java", "Spring Boot", "SQL", "REST APIs"]}],
        "education": prof.get("education", []),
    }


def render_tex(model: dict, template: str = "harvard-serif") -> str:
    if template not in SUPPORTED_TEMPLATES:
        raise ValueError(f"Unsupported TOML template '{template}'; choose from {SUPPORTED_TEMPLATES}")
    idn = model["identity"]
    contact_items = []
    if idn.get("location"):
        contact_items.append(_esc_tex(idn["location"]))
    if idn.get("email"):
        contact_items.append(rf"\href{{mailto:{idn['email']}}}{{{_esc_tex(idn['email'])}}}")
    if idn.get("phone"):
        contact_items.append(_esc_tex(idn["phone"]))
    if idn.get("linkedin_url"):
        contact_items.append(rf"\href{{{idn['linkedin_url']}}}{{{_esc_tex(idn.get('linkedin_label', idn['linkedin_url']))}}}")
    if idn.get("github_url"):
        contact_items.append(rf"\href{{{idn['github_url']}}}{{{_esc_tex(idn.get('github_label', idn['github_url']))}}}")

    lines = [
        rf"\documentclass{{{template}}}",
        r"\begin{document}",
        rf"\resumeHeader{{{_esc_tex(model['name'])}}}{{{_esc_tex(model['headline'])}}}{{{' | '.join(contact_items)}}}",
        r"\section{Work Experience}",
    ]
    for role in model["experience"]:
        lines.append(rf"\roleHeading{{{_esc_tex(role['company'])}}}{{{_esc_tex(role['title'])}}}{{{_esc_tex(role.get('location',''))}}}{{{_esc_tex(role.get('dates',''))}}}")
        lines.append(r"\begin{resumeBullets}")
        for b in role["bullets"]:
            lines.append(r"  \item " + _esc_tex(b["text"]))
        lines.append(r"\end{resumeBullets}")

    if model.get("projects"):
        lines.append(r"\section{Projects}")
        for p in model["projects"]:
            lines.append(rf"\projectHeading{{{_esc_tex(p['name'])}}}{{{_esc_tex(p.get('stack',''))}}}{{{_esc_tex(p.get('provenance','').upper())}}}{{{_esc_tex(p.get('dates',''))}}}")
            lines.append(r"\begin{resumeBullets}")
            for bt in p.get("bullets", []):
                lines.append(r"  \item " + _esc_tex(bt))
            lines.append(r"\end{resumeBullets}")

    if model.get("skills"):
        lines.append(r"\section{Technical Skills}")
        for g in model["skills"]:
            lines.append(rf"\skillRow{{{_esc_tex(g['label'])}}}{{{_esc_tex(', '.join(g['items']))}}}")

    if model.get("education"):
        lines.append(r"\section{Education}")
        for ed in model["education"]:
            lines.append(rf"\eduHeading{{{_esc_tex(ed['school'])}}}{{{_esc_tex(ed['degree'])}}}{{{_esc_tex(ed.get('location',''))}}}{{{_esc_tex(ed.get('dates',''))}}}")

    lines.append(r"\end{document}")
    return "\n".join(lines) + "\n"


def compile_toml(source_dir: Path, out_dir: Path, template: str = "harvard-serif", lane: str = "verified", headline: str = "", compile_pdf: bool = True) -> dict:
    model = resolve_toml_model(source_dir, lane=lane, headline=headline)
    tex_src = render_tex(model, template=template)
    out_dir.mkdir(parents=True, exist_ok=True)
    tex_out = out_dir / "resume.tex"
    tex_out.write_text(tex_src, encoding="utf-8")

    pdf_out = out_dir / "resume.pdf"
    pdf_ok = False
    if compile_pdf and shutil.which("xelatex"):
        cls_src = ROOT / "templates" / "resume" / template / f"{template}.cls"
        with tempfile.TemporaryDirectory() as td:
            tdp = Path(td)
            shutil.copy2(cls_src, tdp / cls_src.name)
            (tdp / "resume.tex").write_text(tex_src, encoding="utf-8")
            r = subprocess.run(["xelatex", "-interaction=nonstopmode", "resume.tex"], cwd=td, capture_output=True, text=True, encoding="utf-8", errors="replace")
            if r.returncode == 0 and (tdp / "resume.pdf").exists():
                shutil.copy2(tdp / "resume.pdf", pdf_out)
                pdf_ok = True

    docx_out = out_dir / "resume.docx"
    docx_ok = False
    try:
        docx_export.export_docx(model, docx_out, style=template)
        docx_ok = True
    except RuntimeError:
        pass

    defense_out = None
    if lane in ("positioning-lab", "sandbox-architect"):
        defense_out = retro_engine.generate_defense_packet(out_dir.name, model, out_dir / "defense-packet.md")

    return {"lane": lane, "template": template, "tex": str(tex_out), "pdf": str(pdf_out) if pdf_ok else "", "docx": str(docx_out) if docx_ok else "", "defense": str(defense_out) if defense_out else ""}


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Compile structured TOML resume into PDF + DOCX + Defense Packet")
    ap.add_argument("--source-dir", type=Path, required=True, help="Directory holding profile.toml, bullets.toml, projects.toml")
    ap.add_argument("--out-dir", type=Path, required=True, help="Destination build directory")
    ap.add_argument("--template", default="harvard-serif", choices=list(SUPPORTED_TEMPLATES))
    ap.add_argument("--lane", default="verified", choices=["verified", "positioning-lab", "sandbox-architect"])
    ap.add_argument("--headline", default="Backend Software Engineer")
    ap.add_argument("--no-pdf", action="store_true")
    args = ap.parse_args(argv)
    res = compile_toml(args.source_dir, args.out_dir, template=args.template, lane=args.lane, headline=args.headline, compile_pdf=not args.no_pdf)
    print(json.dumps(res, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
