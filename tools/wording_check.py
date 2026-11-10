#!/usr/bin/env python3
"""Wording that reads as machine-written, in one place.

resume_check.py (every bullet, at build time) and this script's own CLI (cover letters, form answers and
any other text that goes to an employer) both read these lists, so a word added here is checked everywhere.

    python tools/wording_check.py <file> [<file> ...]   .pdf (the text a reader sees), .tex, .md or .txt
    python tools/wording_check.py <app> --out 03-applications/<app>/cover-check.md
                                                       the application's cover letter (PDF if built, else .md/.tex)

Exit code 1 when anything is found. The aim is the candidate's own plain voice, not hiding tool use:
the facts still come only from the fact ledger, and a question asking whether AI was used is the
candidate's to answer, truthfully.

Sources: the general list is from 2025-26 recruiter write-ups; the Claude 5 list is from a research
report on Claude's stylistic habits (2026-11, unverified blog sources), kept to words with no ordinary
resume use. A word that is a real term in the candidate's field (e.g. "orchestration" for a platform
engineer, "fan out" for messaging) should be removed from the list in a fork rather than avoided.
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

# Words models overuse in general.
GENERAL_TELLS = {
    "delve", "delves", "delving", "tapestry", "testament", "pivotal", "intricate", "meticulous", "meticulously",
    "showcase", "showcasing", "foster", "fostering", "realm", "underscore", "underscores", "elevate", "elevating",
    "embark", "harness", "harnessing", "unlock", "unlocking", "empower", "empowering", "ever-evolving",
    "fast-paced", "landscape", "navigate", "navigating", "holistic", "synergize", "spearheaded", "orchestrated",
    "transformative", "game-changer", "paradigm", "endeavor", "in today's", "it's worth noting", "furthermore",
    "moreover", "additionally", "comprehensive", "streamlined", "passionate about", "thrive", "vibrant", "commendable",
}
# Claude 5 / 5.5 habits: engineering metaphors on ordinary work, and announced candor.
CLAUDE_TELLS = {
    "load-bearing", "blast radius", "footgun", "footguns", "yak shaving", "belt-and-suspenders", "belt and suspenders",
    "belt-and-braces", "smoking gun", "substrate", "the crux", "first-class citizen", "key insight", "add color",
    "utilize", "utilized", "utilizing", "utilization", "genuinely", "worth stating", "stated plainly", "full stop",
    "honest take", "the honest answer", "carry the argument", "quietly", "plainly",
}
AI_TELLS = GENERAL_TELLS | CLAUDE_TELLS

# Sentence shapes models overuse. (name, pattern) on lower-cased text.
CONSTRUCTIONS = [
    ("'not just X' contrast", re.compile(r"\b(?:is ?n[o']t|are ?n[o']t|was ?n[o']t|not) just\b")),
    ("'not only X but also Y'", re.compile(r"\bnot only\b.{0,80}?\bbut also\b")),
    ("'not X, but Y'", re.compile(r"\bnot (?:a |an |the )?\w+(?: \w+)?, but\b")),
    ("announced candor", re.compile(r"\b(?:to be honest|honestly|frankly|let me be clear|here'?s the thing|"
                                    r"the truth is|make no mistake)\b")),
]
# A bullet that ends on ", <verb>ing ...": the participle tail generated bullets lean on.
ING_TAIL = re.compile(r",\s+(?:\w+ly\s+)?(?!during\b|including\b|according\b)\w{3,}ing\b[^,;:]*\.?\s*$", re.I)
EM_DASH = "\u2014"
# Glyphs a PDF parser may drop or fail to match: ligatures (fi, fl, ff, ffi, ffl, ...), and maths look-alikes.
LIGATURES = re.compile("[\ufb00-\ufb06]")
LOOKALIKES = {"\u223c": "~ (tilde operator)", "\u2192": "-> (arrow)", "\u2212": "- (minus sign)", "\u2248": "~ (approx)"}


def tells(text: str) -> list[str]:
    low = " " + text.lower().replace("\u2019", "'") + " "
    return sorted(w for w in AI_TELLS if re.search(rf"(?<![\w-]){re.escape(w)}(?![\w-])", low))


def constructions(text: str) -> list[str]:
    low = text.lower().replace("\u2019", "'")
    return [name for name, rx in CONSTRUCTIONS if rx.search(low)]


def ing_tail(bullet: str) -> bool:
    return bool(ING_TAIL.search(bullet.strip()))


def glyph_issues(text: str) -> list[str]:
    out = []
    lig = LIGATURES.findall(text)
    if lig:
        out.append(f"{len(lig)} ligature glyph(s) ({''.join(sorted(set(lig)))}): parsers searching 'fi'/'fl' miss those words")
    for ch, name in LOOKALIKES.items():
        if ch in text:
            out.append(f"'{name}' U+{ord(ch):04X} x{text.count(ch)}: older parsers drop it or index it as junk")
    return out


# ---------------------------------------------------------------- CLI

def detex(src: str) -> str:
    src = re.sub(r"(?<!\\)%.*", "", src)
    src = src.replace("---", EM_DASH).replace("--", "\u2013").replace("\\&", "&").replace("\\%", "%").replace("\\$", "$")
    src = re.sub(r"\\(?:begin|end)\{[^}]*\}", " ", src)
    src = re.sub(r"\\[a-zA-Z@]+\*?(?:\[[^\]]*\])?", " ", src)
    return re.sub(r"[{}]", " ", src)


def read(p: Path) -> str:
    if p.suffix.lower() == ".pdf":
        import pymupdf as fitz
        return "\n".join(pg.get_text("text") for pg in fitz.open(p))
    t = p.read_text(encoding="utf-8")
    return detex(t) if p.suffix.lower() == ".tex" else t


def report(p: Path) -> list[str]:
    t = read(p)
    flat = re.sub(r"\s+", " ", t)
    found = []
    if (w := tells(flat)):
        found.append("Machine-sounding words: " + ", ".join(w))
    if (c := constructions(flat)):
        found.append("Overused sentence shapes: " + ", ".join(c))
    if (n := flat.count(EM_DASH)):
        found.append(f"Em dashes: {n} (use a comma, colon or full stop)")
    if p.suffix.lower() == ".pdf":
        found += glyph_issues(t)
    return found


def cover_letter(app: str) -> Path | None:
    a = ROOT / "03-applications" / app
    pdfs = [p for p in a.glob("*.pdf") if "cover" in p.name.lower()]
    src = next((a / n for n in ("cover-letter.md", "cover-letter.tex") if (a / n).exists()), None)
    if pdfs and (src is None or pdfs[0].stat().st_mtime >= src.stat().st_mtime):
        return pdfs[0]
    return src


def main(argv: list[str]) -> int:
    out = None
    if "--out" in argv:
        i = argv.index("--out")
        out, argv = Path(argv[i + 1]), argv[:i] + argv[i + 2:]
    if not argv:
        print(__doc__)
        return 2
    files: list[Path] = []
    for a in argv:
        p = Path(a)
        if p.exists():
            files.append(p)
        elif (ROOT / "03-applications" / a).is_dir():
            c = cover_letter(a)
            if c:
                files.append(c)
            else:
                print(f"{a}: no cover letter")
        else:
            print(f"{a}: not a file or application folder")
            return 2
    lines, bad = ["# Wording check", "", "`python tools/wording_check.py` (lists in that file).", ""], False
    for f in files:
        found = report(f)
        bad |= bool(found)
        rel = f.resolve().relative_to(ROOT) if f.resolve().is_relative_to(ROOT) else f
        lines.append(f"## {rel.as_posix() if hasattr(rel, 'as_posix') else rel}")
        lines += [f"- {x}" for x in found] or ["- clean"]
        lines.append("")
    text = "\n".join(lines)
    if out:
        out.write_text(text, encoding="utf-8")
    sys.stdout.buffer.write(text.encode("utf-8"))
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
