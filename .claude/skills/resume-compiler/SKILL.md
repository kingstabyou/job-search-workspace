---
name: resume-compiler
description: Compile, audit, and export 1-page ATS-native PDF + DOCX resumes across 5 templates (harvard-serif, executive-slate, jake-classic, deedy, europass), cover letters, and optional TOML structured mode.
allowed-tools: Read, Write, Edit, Glob, Grep, Bash(python tools/build_resume.py *), Bash(python tools/compile_toml.py *), Bash(python tools/docx_export.py *), Bash(python tools/cover_letter.py *), Bash(python tools/resume_check.py *)
---

Follow the full workflow in `.agents/skills/resume-compiler/SKILL.md`, `framework/resume-rules.md`, and `framework/three-lanes.md`.
Lane 1 (`verified`) is the default; Lanes 2A/2B require explicit candidate opt-in and an accompanying `defense-packet.md`.
