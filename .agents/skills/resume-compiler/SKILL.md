---
name: resume-compiler
description: Compile, audit, compare, and tailor 1-page ATS-native PDF + DOCX resumes across 5 LaTeX templates (harvard-serif, executive-slate, jake-classic, deedy, europass), cover letters, and optional TOML structured mode across Verified (Lane 1), Positioning-Lab (Lane 2A), and Sandbox-Architect (Lane 2B). Triggers on: build resume, compile resume, export docx, switch template, cover letter, compare lanes, tailor resume.
---

# Resume Compiler Skill (5 Templates · PDF + DOCX · ATS Precision)

## Capabilities
1. **Classic `.tex` Workflow (Default):** Build any application or track using `python tools/build_resume.py` across `deedy`, `harvard-serif`, `executive-slate`, `jake-classic`, or `europass` (2-page LuaLaTeX).
2. **Optional Structured TOML Workflow:** Maintain `profile.toml`, `bullets.toml`, `projects.toml`, and `tracks.toml` inside `02-resume/source/` (scaffolded from `templates/*.example.toml`) and compile via `python tools/compile_toml.py --track <name> --template harvard-serif` (emits `.pdf`, `.docx`, `.txt`, `audit.md`, and automatic `defense-packet.md` for Lanes 2A/2B).
3. **Native `.docx` Export:** Convert any compiled resume into a clean ATS-friendly Word document via `python tools/docx_export.py`.
4. **1-Page Cover Letters:** Scaffold and compile matching PDF + DOCX cover letters via `python tools/cover_letter.py <app> [--init]`.
5. **Full ATS & Style Verification:** Always run `python tools/resume_check.py` (1-page exact, >=9.8pt body, 0 `Overfull \hbox`, 0 PyMuPDF OpenResume glyph fusions, 0 AI tells/em dashes via `tools/wording_check.py`).

## Rules
- Default to **Lane 1 (`verified`)** using only `confirmed` facts from `01-career-facts/fact-ledger.md`.
- Only use Lane 2A (`positioning-lab`) or Lane 2B (`sandbox-architect`) when explicitly requested by the candidate (`framework/three-lanes.md`), and always pair with `defense-packet.md` and `tools/divergence.py`.
- Never hand-edit generated build artifacts; edit source `.tex` or `.toml` files cleanly.
