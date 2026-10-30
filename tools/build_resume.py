#!/usr/bin/env python3
"""Build a resume PDF headlessly with XeLaTeX and report its page count.

  python tools/build_resume.py                     master: 02-resume/resume.tex
  python tools/build_resume.py <company>_<role>    03-applications/<company>_<role>/resume.tex
  python tools/build_resume.py --tex PATH          any resume.tex (the PDF lands beside it)

Options:
  --template NAME   template folder under templates/resume/ (default: deedy)
  --as FILE.pdf     also copy the PDF under this name beside the source, for uploading
                    (a recruiter sees the file name: "Firstname_Lastname_Resume.pdf")

The template's class, styles and fonts are copied next to the .tex in build/<name>/
(git-ignored), so fontspec's relative font paths resolve; the PDF is copied back
beside the source under the source's name (resume.tex -> resume.pdf,
resume-europass.tex -> resume-europass.pdf). A template may carry template.json with
{"engine": "xelatex", "pages": 1, "runs": 1, "source": "resume.tex"}; "max_pages": 2
instead of "pages" accepts any count up to it. "source" is the file name the template
expects in an application folder or 02-resume/ (e.g. resume-europass.tex).

The engine is found on PATH, then in the usual MiKTeX / TeX Live / MacTeX folders;
set RESUME_TEX_ENGINE to its full path to override.

Exit 0 when the build succeeds on the template's page goal, 1 when LaTeX fails,
3 when the PDF has a different number of pages (or more than max_pages).

  python tools/build_resume.py --template europass             02-resume/resume-europass.tex
  python tools/build_resume.py acme_backend --template europass
"""
import argparse
import glob
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MASTER = ROOT / "02-resume"
APPS = ROOT / "03-applications"
TEMPLATES = ROOT / "templates" / "resume"
BUILD = ROOT / "build"


def find_engine(name: str) -> str | None:
    override = os.environ.get("RESUME_TEX_ENGINE")
    if override:
        return override if Path(override).is_file() else None
    found = shutil.which(name)
    if found:
        return found
    exe = name + (".exe" if os.name == "nt" else "")
    candidates = [
        Path(os.environ.get("LOCALAPPDATA", "")) / "Programs" / "MiKTeX" / "miktex" / "bin" / "x64" / exe,
        Path(os.environ.get("ProgramFiles", "C:/Program Files")) / "MiKTeX" / "miktex" / "bin" / "x64" / exe,
        Path("/Library/TeX/texbin") / exe,
    ]
    candidates += [Path(p) for p in sorted(glob.glob(f"C:/texlive/*/bin/windows/{exe}"), reverse=True)]
    candidates += [Path(p) for p in sorted(glob.glob(f"/usr/local/texlive/*/bin/*/{exe}"), reverse=True)]
    return next((str(c) for c in candidates if c.is_file()), None)


def main() -> int:
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")
        except AttributeError:
            pass
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("app", nargs="?", help="<company>_<role> under 03-applications (default: the master resume)")
    ap.add_argument("--tex", help="build this .tex instead")
    ap.add_argument("--template", default="deedy")
    ap.add_argument("--as", dest="upload_name", help="also copy the PDF beside the source under this file name")
    a = ap.parse_args()

    template = TEMPLATES / a.template
    if not template.is_dir():
        print(f"no template folder {template}", file=sys.stderr)
        return 1
    conf = {"engine": "xelatex", "pages": 1, "runs": 1, "source": "resume.tex"}
    if (template / "template.json").is_file():
        conf.update(json.loads((template / "template.json").read_text(encoding="utf-8")))
    if a.tex:
        tex = Path(a.tex).resolve()
        name = tex.parent.name or "resume"
    elif a.app:
        tex = APPS / a.app / conf["source"]
        name = a.app
    else:
        tex = MASTER / conf["source"]
        name = "_master"
    name += "" if a.template == "deedy" else f"_{a.template}"
    if not tex.is_file():
        print(f"not found: {tex}", file=sys.stderr)
        return 1
    engine = find_engine(conf["engine"])
    if not engine:
        print(f"{conf['engine']} not found: install MiKTeX, TeX Live or MacTeX, or set RESUME_TEX_ENGINE", file=sys.stderr)
        return 1

    out = BUILD / re.sub(r"[^\w.-]", "_", name)
    if out.exists():
        shutil.rmtree(out)
    out.mkdir(parents=True)
    for item in template.iterdir():
        if item.name in ("resume.tex", "template.json") or item.suffix in (".md", ".pdf"):
            continue
        (shutil.copytree if item.is_dir() else shutil.copy2)(item, out / item.name)
    shutil.copy2(tex, out / "resume.tex")

    ok = True
    for _ in range(int(conf["runs"])):
        proc = subprocess.run([engine, "-interaction=nonstopmode", "-halt-on-error", "resume.tex"], cwd=out,
                              capture_output=True, text=True, encoding="utf-8", errors="replace")
        if proc.returncode != 0:
            ok = False
            break
    log_file = out / "resume.log"
    log = log_file.read_text(encoding="utf-8", errors="replace") if log_file.is_file() else ""
    if not ok or not (out / "resume.pdf").is_file():
        errors = [ln for ln in log.splitlines() if ln.startswith("!")]
        print("\n".join(errors[:10]) or (proc.stdout[-2000:] if not log else ""), file=sys.stderr)
        print(f"LaTeX failed; full log: {log_file}", file=sys.stderr)
        return 1

    m = re.search(r"Output written on resume\.pdf \((\d+) page", log)
    pages = int(m.group(1)) if m else -1
    overfull = len(re.findall(r"Overfull \\hbox", log))
    pdf = tex.with_suffix(".pdf")
    shutil.copy2(out / "resume.pdf", pdf)
    print(f"Built: {pdf}")
    if a.upload_name:
        upload = tex.parent / Path(a.upload_name).name
        shutil.copy2(out / "resume.pdf", upload)
        print(f"Upload copy: {upload}")
    if "max_pages" in conf:
        limit = int(conf["max_pages"])
        good = 1 <= pages <= limit
        print(f"Pages: {pages}" + ("" if good else f"   <-- MORE THAN {limit} PAGE(S)"))
    else:
        goal = int(conf["pages"])
        good = pages == goal
        print(f"Pages: {pages}" + ("" if good else f"   <-- NOT {goal} PAGE(S)"))
    print(f"Overfull hbox warnings: {overfull}")
    return 0 if good else 3


if __name__ == "__main__":
    sys.exit(main())
