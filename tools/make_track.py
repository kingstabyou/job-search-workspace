#!/usr/bin/env python3
"""Track bases: per-kind-of-role starting resumes, generated from the master and 02-resume/tracks.toml.

A track (say backend, ai, platform, abroad) is the master with its own headline, optional summary, bullet
order per job, skills-line order and job locations. The master's wording stays the single source: change
02-resume/resume.tex, regenerate, and every track follows. What each track changes, and why, is in
tracks.toml (personal, git-ignored; start from templates/tracks.example.toml).

    python tools/make_track.py ai                     writes 02-resume/tracks/ai/resume.tex
    python tools/make_track.py ai --build             ... and builds it (tools/build_resume.py)
    python tools/make_track.py --all [--build]        every generated track
    python tools/make_track.py --pick "AI Engineer" [--location "Berlin"]
                                                      which track an application should start from

An application copies its track's resume.tex (or the master, for a track with source = "master") into
03-applications/<company>_<role>/ and tailors from there. Wording changes always go in the master.
"""

import argparse
import re
import subprocess
import sys
import tomllib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MASTER = ROOT / "02-resume"
CONFIG = MASTER / "tracks.toml"
BS = "\\"


def load(path: Path = CONFIG) -> dict:
    if not path.is_file():
        sys.exit(f"no {path.relative_to(ROOT) if path.is_relative_to(ROOT) else path}; copy "
                 "templates/tracks.example.toml there and edit it")
    return tomllib.loads(path.read_text(encoding="utf-8"))


def tracks_of(cfg: dict) -> dict:
    return {k: v for k, v in cfg.items() if k != "settings"}


def pick(title: str, location: str | None, cfg: dict) -> str:
    """The track for a posting: the 'away' track when the location is outside the home pattern, else the track
    whose pick phrases match the title most; ties and no match go to the default track."""
    s = cfg.get("settings", {})
    tracks = tracks_of(cfg)
    default = s.get("default", next(iter(tracks)))
    home, away = s.get("home_locations"), s.get("away_track")
    loc = (location or "").strip()
    if home and away and loc and loc.lower() != "remote" and not re.search(home, loc, re.I):
        return away
    t = title.lower()
    hits = {name: sum(1 for p in c.get("pick", []) if re.search(rf"(?<![a-z]){re.escape(p)}(?![a-z])", t))
            for name, c in tracks.items()}
    # A specialised track beats the generic words: "AI Software Engineer" is ai, not the default.
    specific = sorted(((h, n) for n, h in hits.items() if n != default and h > 0), reverse=True)
    return specific[0][1] if specific else default


def company_block(src: str, company: str) -> tuple[int, int]:
    """Span of one job: from its \\resumeHeading to the next job or section."""
    m = re.search(rf"{re.escape(BS)}resumeHeading\{{{re.escape(company)}\}}", src)
    if not m:
        sys.exit(f"no {BS}resumeHeading{{{company}}} in the master resume.tex")
    nxt = re.compile(rf"{re.escape(BS)}resumeHeading\{{|{re.escape(BS)}section\{{").search(src, m.end())
    return m.start(), nxt.start() if nxt else len(src)


def reorder(block: str, keys: list[str], rewrite: dict, company: str) -> str:
    """The job's bullets in the order of `keys`, under one list (sub-headings dropped); unlisted ones left out."""
    head = block.splitlines()[0]
    items = [ln.strip() for ln in block.splitlines() if ln.strip().startswith(BS + "item ")]
    tail = block[block.rfind(BS + "end{bullets}") + len(BS + "end{bullets}"):]
    chosen = []
    for k in keys:
        found = [it for it in items if k in it]
        if len(found) != 1:
            sys.exit(f"{company}: bullet key '{k}' matches {len(found)} bullets; make it unique")
        chosen.append(found[0])
    for k, text in rewrite.items():
        hit = [i for i, it in enumerate(chosen) if k in it]
        if len(hit) != 1:
            sys.exit(f"{company}: rewrite key '{k}' matches {len(hit)} chosen bullets")
        chosen[hit[0]] = BS + "item " + text.strip()
    for it in [it for it in items if it not in chosen and not any(k in it for k in rewrite)]:
        print(f"  left out ({company}): {it[6:90]}...")
    body = "\n".join("    " + it for it in chosen)
    return f"{head}\n{BS}begin{{bullets}}\n{body}\n{BS}end{{bullets}}{tail}"


def generate_text(src: str, name: str, cfg: dict) -> str:
    if cfg.get("headline"):
        src, n = re.subn(r"(\\normalsize \\upshape ).*?( \\\\ \\vspace\{1pt\})",
                         lambda m: m.group(1) + cfg["headline"] + m.group(2), src, count=1)
        if not n:
            sys.exit("headline line (\\normalsize \\upshape ... \\\\ \\vspace{1pt}) not found in the master")
    for company, place in cfg.get("location", {}).items():
        src, n = re.subn(rf"(\\resumeHeading\{{{re.escape(company)}\}}\{{[^}}]*\}}\{{)[^}}]*(\}})",
                         lambda m: m.group(1) + place + m.group(2), src, count=1)
        if not n:
            sys.exit(f"no {BS}resumeHeading{{{company}}} for track '{name}' location")
    for company, keys in cfg.get("order", {}).items():
        a, b = company_block(src, company)
        src = src[:a] + reorder(src[a:b], keys, cfg.get("rewrite", {}), company) + src[b:]
    if cfg.get("summary"):
        # 11pt on 13pt: the bullets' size (a bare paragraph after \section comes out smaller)
        block = (f"{BS}section{{Summary}}\n{BS}sectionsep\n{{{BS}fontsize{{11pt}}{{13pt}}{BS}selectfont{BS}noindent "
                 f"{cfg['summary'].strip()}{BS}par}}\n{BS}sectionsep\n\n")
        i = src.index(BS + "section{Work Experience}")
        src = src[:i] + block + src[i:]
    if cfg.get("skills_order"):
        m = re.search(r"\\begin\{skillList\}(.*?)\\end\{skillList\}", src, re.S)
        if not m:
            sys.exit("skills_order given but the master has no skillList")
        lines = {re.match(r"\\singleItem\{([^}]*?):?\}", ln.strip()).group(1): ln.strip()
                 for ln in m.group(1).splitlines() if ln.strip().startswith(BS + "singleItem")}
        missing = [k for k in cfg["skills_order"] if k not in lines]
        if missing or len(cfg["skills_order"]) != len(lines):
            sys.exit(f"skills_order {cfg['skills_order']} must name each skills line once: {list(lines)}")
        body = f"\n    {BS}{BS}\n".join("    " + lines[k] for k in cfg["skills_order"])
        src = src[:m.start(1)] + "\n" + body + "\n" + src[m.end(1):]
    banner = (f"% GENERATED by tools/make_track.py from 02-resume/resume.tex and tracks.toml (track '{name}': "
              f"{cfg.get('title', '')}).\n% Do not edit here: change the master or tracks.toml and regenerate.\n")
    return banner + src


def generate(name: str, cfg: dict) -> Path:
    out = MASTER / "tracks" / name / "resume.tex"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(generate_text((MASTER / "resume.tex").read_text(encoding="utf-8"), name, cfg),
                   encoding="utf-8", newline="\n")
    return out


def main() -> int:
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("track", nargs="?")
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--build", action="store_true", help="build each generated track with tools/build_resume.py")
    ap.add_argument("--pick", metavar="TITLE", help="posting title to choose a track for")
    ap.add_argument("--location", help="with --pick: the posting's location")
    a = ap.parse_args()
    cfg = load()
    tracks = tracks_of(cfg)
    if a.pick:
        name = pick(a.pick, a.location, cfg)
        base = MASTER / "resume.tex" if tracks[name].get("source") == "master" else MASTER / "tracks" / name / "resume.tex"
        print(f"{name}\t{tracks[name].get('title', '')}\t{base.relative_to(ROOT).as_posix()}")
        return 0
    names = [n for n, c in tracks.items() if c.get("source") != "master"] if a.all else [a.track]
    if not names or names == [None]:
        ap.error("name a track, --all or --pick")
    rc = 0
    for n in names:
        if n not in tracks:
            sys.exit(f"unknown track '{n}'; tracks: {', '.join(tracks)}")
        if tracks[n].get("source") == "master":
            print(f"{n}: the master itself (02-resume/resume.tex); nothing to generate")
            continue
        out = generate(n, tracks[n])
        print(f"{n}: {out.relative_to(ROOT).as_posix()}")
        if a.build:
            rc |= subprocess.run([sys.executable, str(ROOT / "tools" / "build_resume.py"), "--tex", str(out)]).returncode
    return rc


if __name__ == "__main__":
    sys.exit(main())
