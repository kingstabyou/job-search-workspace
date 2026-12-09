#!/usr/bin/env python3
"""Native ATS-friendly .docx resume exporter (zero tables, single-column linear reading order).

Converts either a structured resume model dict (from `tools/compile_toml.py`) OR an existing
LaTeX `.tex` resume (parsed cleanly across `harvard-serif`, `executive-slate`, `jake-classic`,
and `deedy` macros) into a matching Microsoft Word `.docx` file.

Requires optional `python-docx` (`pip install python-docx`). Exits cleanly with an install
hint if `python-docx` is not installed.

Usage:
  python tools/docx_export.py <resume.tex> [--out resume.docx] [--style harvard-serif|executive-slate|jake-classic|deedy]
"""
from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def _strip_tex(s: str) -> str:
    s = (s or "").replace(r"\abt", "~").replace(r"\&", "&").replace(r"\%", "%").replace(r"\#", "#").replace(r"\_", "_")
    s = re.sub(r"\\href\{[^}]*\}\{([^}]*)\}", r"\1", s)
    s = re.sub(r"\\underline\{([^}]*)\}", r"\1", s)
    s = re.sub(r"\\textbar\{\}", "|", s)
    s = re.sub(r"\\(?:textbf|textit|emph|scshape|latoRegular|descript|location|runsubsection)\{([^}]*)\}", r"**\1**" if False else r"\1", s)
    s = re.sub(r"\\[A-Za-z]+\*?(?:\[[^\]]*\])?", "", s)
    return re.sub(r"\s+", " ", s.replace("{", "").replace("}", "")).strip()


def _tex_to_md_bold(s: str) -> str:
    s = (s or "").replace(r"\abt", "~").replace(r"\&", "&").replace(r"\%", "%").replace(r"\#", "#").replace(r"\_", "_")
    s = re.sub(r"\\textbf\{([^}]*)\}", r"**\1**", s)
    s = re.sub(r"\\href\{[^}]*\}\{([^}]*)\}", r"\1", s)
    s = re.sub(r"\\underline\{([^}]*)\}", r"\1", s)
    s = re.sub(r"\\[A-Za-z]+\*?(?:\[[^\]]*\])?", "", s)
    return re.sub(r"\s+", " ", s.replace("{", "").replace("}", "")).strip()


def parse_tex_to_model(tex_path: Path) -> dict:
    """Parse any of our 4 single-page LaTeX templates into a normalized resume model."""
    src = tex_path.read_text(encoding="utf-8", errors="replace")
    src = re.sub(r"(?m)(?<!\\)%.*$", "", src)

    # Header extraction (new templates: \resumeHeader{name}{headline}{contact})
    name, headline, contact = "Candidate", "", ""
    m_hdr = re.search(r"\\resumeHeader\s*\{([^}]*)\}\s*\{([^}]*)\}\s*\{((?:[^{}]|\{[^{}]*\})*)\}", src, re.S)
    if m_hdr:
        name = _strip_tex(m_hdr.group(1))
        headline = _strip_tex(m_hdr.group(2))
        contact = _strip_tex(m_hdr.group(3))
    else:
        m_yn = re.search(r"\\newcommand\{\\yourName\}\{([^}]*)\}", src)
        m_ye = re.search(r"\\newcommand\{\\yourEmail\}\{([^}]*)\}", src)
        m_yp = re.search(r"\\newcommand\{\\yourPhone\}\{([^}]*)\}", src)
        if m_yn:
            name = m_yn.group(1).strip()
        contact = " | ".join(x for x in [m_ye.group(1).strip() if m_ye else "", m_yp.group(1).strip() if m_yp else ""] if x)

    # Experience blocks (\roleHeading or \resumeHeading)
    experience: list[dict] = []
    role_rx = re.compile(r"\\(?:roleHeading|resumeHeading)\s*\{([^}]*)\}\s*\{([^}]*)\}\s*\{([^}]*)\}\s*\{([^}]*)\}")
    matches = list(role_rx.finditer(src))
    for i, m in enumerate(matches):
        start = m.end()
        end = matches[i + 1].start() if i + 1 < len(matches) else src.find(r"\section{", start)
        if end == -1:
            end = len(src)
        chunk = src[start:end]
        bullets = [{"text": _tex_to_md_bold(b.group(1))} for b in re.finditer(r"\\item\s+([^\n]+)", chunk)]
        experience.append({
            "company": _strip_tex(m.group(1)),
            "title": _strip_tex(m.group(2)),
            "location": _strip_tex(m.group(3)),
            "dates": _strip_tex(m.group(4)),
            "bullets": bullets,
        })

    # Projects (\projectHeading)
    projects: list[dict] = []
    proj_rx = re.compile(r"\\projectHeading\s*\{([^}]*)\}\s*\{([^}]*)\}\s*\{([^}]*)\}\s*\{([^}]*)\}")
    pmatches = list(proj_rx.finditer(src))
    for i, m in enumerate(pmatches):
        start = m.end()
        end = pmatches[i + 1].start() if i + 1 < len(pmatches) else src.find(r"\section{", start)
        if end == -1:
            end = len(src)
        chunk = src[start:end]
        bullets = [_tex_to_md_bold(b.group(1)) for b in re.finditer(r"\\item\s+([^\n]+)", chunk)]
        projects.append({
            "name": _strip_tex(m.group(1)),
            "stack": _strip_tex(m.group(2)),
            "dates": _strip_tex(m.group(4)) or _strip_tex(m.group(3)),
            "bullets": bullets,
        })

    # Skills (\skillRow{label}{items} or \singleItem{label}{items})
    skills: list[dict] = []
    for m in re.finditer(r"\\(?:skillRow|singleItem)\s*\{([^}]*)\}\s*\{([^}]*)\}", src):
        lbl = _strip_tex(m.group(1)).rstrip(":")
        items = [x.strip() for x in _strip_tex(m.group(2)).split(",") if x.strip()]
        if lbl and items:
            skills.append({"label": lbl, "items": items})

    # Education (\eduHeading or \educationHeading)
    education: list[dict] = []
    for m in re.finditer(r"\\(?:eduHeading|educationHeading)\s*\{([^}]*)\}\s*\{([^}]*)\}\s*\{([^}]*)\}\s*\{([^}]*)\}", src):
        education.append({
            "school": _strip_tex(m.group(1)),
            "degree": _strip_tex(m.group(2)),
            "location": _strip_tex(m.group(3)),
            "dates": _strip_tex(m.group(4)),
        })

    return {
        "name": name,
        "headline": headline,
        "contact": contact,
        "summary": "",
        "experience": experience,
        "projects": projects,
        "skills": skills,
        "education": education,
    }


def _add_md_runs(p, text: str, font_name: str, font_size: float, color_rgb: tuple[int, int, int]) -> None:
    from docx.shared import Pt, RGBColor
    for tok in re.split(r"(\*\*[^*]+\*\*)", text):
        if not tok:
            continue
        bold = tok.startswith("**") and tok.endswith("**")
        run = p.add_run(tok[2:-2] if bold else tok)
        run.bold = bold
        run.font.name = font_name
        run.font.size = Pt(font_size)
        run.font.color.rgb = RGBColor(*color_rgb)


def export_docx(model: dict, out_path: Path, style: str = "harvard-serif") -> Path:
    try:
        from docx import Document
        from docx.enum.text import WD_ALIGN_PARAGRAPH
        from docx.oxml import OxmlElement
        from docx.oxml.ns import qn
        from docx.shared import Inches, Pt, RGBColor
    except ImportError as exc:
        raise RuntimeError("python-docx is required for .docx export. Install via: pip install python-docx") from exc

    palettes = {
        "harvard-serif": ("Palatino Linotype", (17, 17, 17), (17, 17, 17), (63, 63, 70), True),
        "executive-slate": ("Calibri", (15, 23, 42), (15, 76, 129), (71, 85, 105), False),
        "jake-classic": ("Georgia", (0, 0, 0), (0, 0, 0), (51, 51, 51), True),
        "deedy": ("Calibri", (20, 20, 20), (30, 58, 138), (75, 85, 99), True),
    }
    font_name, ink, accent, muted, centered = palettes.get(style, palettes["harvard-serif"])

    doc = Document()
    for sec in doc.sections:
        sec.top_margin = Inches(0.45)
        sec.bottom_margin = Inches(0.45)
        sec.left_margin = Inches(0.55)
        sec.right_margin = Inches(0.55)

    def _rule(p, hex_color: str = "222222") -> None:
        pPr = p._p.get_or_add_pPr()
        pBdr = OxmlElement("w:pBdr")
        bot = OxmlElement("w:bottom")
        bot.set(qn("w:val"), "single")
        bot.set(qn("w:sz"), "6")
        bot.set(qn("w:space"), "2")
        bot.set(qn("w:color"), hex_color)
        pBdr.append(bot)
        pPr.append(pBdr)

    def _section(title: str) -> None:
        p = doc.add_paragraph()
        p.paragraph_format.space_before = Pt(6)
        p.paragraph_format.space_after = Pt(2)
        r = p.add_run(title.upper())
        r.bold = True
        r.font.name = font_name
        r.font.size = Pt(10.5)
        r.font.color.rgb = RGBColor(*accent)
        _rule(p, f"{accent[0]:02X}{accent[1]:02X}{accent[2]:02X}")

    # Masthead
    p_name = doc.add_paragraph()
    p_name.alignment = WD_ALIGN_PARAGRAPH.CENTER if centered else WD_ALIGN_PARAGRAPH.LEFT
    p_name.paragraph_format.space_after = Pt(1)
    rn = p_name.add_run(model.get("name") or model.get("identity", {}).get("name", "Candidate"))
    rn.bold = True
    rn.font.name = font_name
    rn.font.size = Pt(16)
    rn.font.color.rgb = RGBColor(*ink)

    if model.get("headline"):
        p_hl = doc.add_paragraph()
        p_hl.alignment = WD_ALIGN_PARAGRAPH.CENTER if centered else WD_ALIGN_PARAGRAPH.LEFT
        p_hl.paragraph_format.space_after = Pt(1)
        rh = p_hl.add_run(model["headline"])
        rh.font.name = font_name
        rh.font.size = Pt(10)
        rh.font.color.rgb = RGBColor(*accent)

    if model.get("contact"):
        p_ct = doc.add_paragraph()
        p_ct.alignment = WD_ALIGN_PARAGRAPH.CENTER if centered else WD_ALIGN_PARAGRAPH.LEFT
        p_ct.paragraph_format.space_after = Pt(4)
        rc = p_ct.add_run(model["contact"])
        rc.font.name = font_name
        rc.font.size = Pt(9.5)
        rc.font.color.rgb = RGBColor(*muted)

    if model.get("summary"):
        _section("Summary")
        ps = doc.add_paragraph()
        ps.paragraph_format.space_after = Pt(2)
        _add_md_runs(ps, model["summary"], font_name, 9.8, ink)

    if model.get("experience"):
        _section("Work Experience")
        for role in model["experience"]:
            pr = doc.add_paragraph()
            pr.paragraph_format.space_before = Pt(3)
            pr.paragraph_format.space_after = Pt(1)
            r1 = pr.add_run(f"{role['company']} — {role['title']}")
            r1.bold = True
            r1.font.name = font_name
            r1.font.size = Pt(10)
            r1.font.color.rgb = RGBColor(*ink)
            r2 = pr.add_run(f"  |  {role.get('location', '')}  |  {role.get('dates', '')}")
            r2.italic = True
            r2.font.name = font_name
            r2.font.size = Pt(9.5)
            r2.font.color.rgb = RGBColor(*muted)
            for b in role.get("bullets", []):
                txt = b["text"] if isinstance(b, dict) else str(b)
                pb = doc.add_paragraph(style="List Bullet")
                pb.paragraph_format.space_before = Pt(0)
                pb.paragraph_format.space_after = Pt(1.2)
                _add_md_runs(pb, txt, font_name, 9.8, ink)

    if model.get("projects"):
        _section("Projects")
        for prj in model["projects"]:
            pp = doc.add_paragraph()
            pp.paragraph_format.space_before = Pt(3)
            pp.paragraph_format.space_after = Pt(1)
            r1 = pp.add_run(prj["name"])
            r1.bold = True
            r1.font.name = font_name
            r1.font.size = Pt(10)
            r1.font.color.rgb = RGBColor(*ink)
            if prj.get("stack") or prj.get("dates"):
                r2 = pp.add_run(f"  |  {prj.get('stack', '')}  ({prj.get('dates', '')})")
                r2.italic = True
                r2.font.name = font_name
                r2.font.size = Pt(9.5)
                r2.font.color.rgb = RGBColor(*muted)
            for bt in prj.get("bullets", []):
                pb = doc.add_paragraph(style="List Bullet")
                pb.paragraph_format.space_after = Pt(1.2)
                _add_md_runs(pb, bt, font_name, 9.8, ink)

    if model.get("skills"):
        _section("Technical Skills")
        for grp in model["skills"]:
            pk = doc.add_paragraph()
            pk.paragraph_format.space_after = Pt(1.2)
            rk = pk.add_run(f"{grp['label']}: ")
            rk.bold = True
            rk.font.name = font_name
            rk.font.size = Pt(9.8)
            rk.font.color.rgb = RGBColor(*ink)
            rv = pk.add_run(", ".join(grp["items"]))
            rv.font.name = font_name
            rv.font.size = Pt(9.8)
            rv.font.color.rgb = RGBColor(*ink)

    if model.get("education"):
        _section("Education")
        for ed in model["education"]:
            pe = doc.add_paragraph()
            pe.paragraph_format.space_after = Pt(1.5)
            r1 = pe.add_run(f"{ed['school']}, {ed['degree']}")
            r1.bold = True
            r1.font.name = font_name
            r1.font.size = Pt(9.8)
            r1.font.color.rgb = RGBColor(*ink)
            r2 = pe.add_run(f"  |  {ed.get('location', '')}  |  {ed.get('dates', '')}")
            r2.font.name = font_name
            r2.font.size = Pt(9.5)
            r2.font.color.rgb = RGBColor(*muted)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    doc.save(str(out_path))
    return out_path


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Export a LaTeX resume to a matching ATS-safe .docx")
    ap.add_argument("tex", type=Path, help="Path to resume.tex")
    ap.add_argument("--out", type=Path, default=None, help="Output .docx path (default: alongside .tex)")
    ap.add_argument("--style", default="harvard-serif", choices=["harvard-serif", "executive-slate", "jake-classic", "deedy"])
    args = ap.parse_args(argv)
    if not args.tex.exists():
        sys.exit(f"File not found: {args.tex}")
    model = parse_tex_to_model(args.tex)
    out = args.out or args.tex.with_suffix(".docx")
    export_docx(model, out, style=args.style)
    print(f"[DOCX] Exported {out} (roles={len(model['experience'])}, skills={len(model['skills'])})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
