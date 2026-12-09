"""Privacy check: keep personal data out of commits.

This repo is meant to be public, but the person using it fills it with their
career history. Two checks stop that history from reaching a commit:

  1. Path check: nothing inside a personal folder is committed except its
     README.md (the .gitignore already does this; the check catches a forced
     `git add -f`).
  2. Term check: no committed file contains a term listed in `.privacy-terms`
     (git-ignored, one term per line: your name, employers, email, city,
     internal system names...). Terms match case-insensitively as whole words;
     prefix a line with `cs:` to match it case-sensitively (for short
     acronyms). Lines starting with # are comments. Email addresses are also
     flagged unless they are placeholders (example.com, noreply) or sit in a
     third-party licence file (LICENSE, OFL.txt) or a binary file (fonts, images).

Usage (from the repo root; on Windows `python`, not `python3`):
  python tools/privacy_check.py            check every tracked file
  python tools/privacy_check.py --staged   check what is staged (the pre-commit hook)

Exit 0 when clean, 1 when something personal was found.
"""
import argparse
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
PERSONAL_DIRS = (
    "decision-log.md", "00-inbox/", "01-career-facts/", "02-resume/", "03-applications/",
    "04-playbooks/", "05-upskilling/", "06-interview-prep/", "07-markets/", "08-search/", "09-dashboard/",
)
TERMS_FILE = ROOT / ".privacy-terms"
EMAIL = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[A-Za-z]{2,}\b")  # a letter TLD, so pkg@1.2.3 is not an address
SECRET_TOKEN = re.compile(r"(?:sk-(?:ant|proj|live)-[A-Za-z0-9_-]{16,}|ghp_[A-Za-z0-9]{24,}|AIza[0-9A-Za-z_-]{35}|AKIA[0-9A-Z]{16})")
USER_HOME_PATH = re.compile(r"(?:C:\\Users\\|/Users/|/home/)(?!alex\b|example\b|user\b|<user>)[A-Za-z0-9._-]{2,}", re.I)
FROZEN_CLAUDE_ARTIFACT = re.compile(r"https?://claude\.ai/artifact/[A-Za-z0-9_-]+")
# Third-party licence files carry their authors' contact addresses; they still get the term check.
LICENCE_FILES = {"LICENSE", "OFL.txt", "UPSTREAM-LICENSE"}
SAFE_EMAIL = re.compile(r"@(?:example\.(?:com|org|net)|evil\.(?:io|com)|users\.noreply\.github\.com|anthropic\.com|northwind\.example|contoso\.example)$|^noreply@", re.I)


def git(*args):
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, check=True,
                          text=True, encoding="utf-8", errors="replace").stdout


def changed_files(staged):
    out = git("diff", "--cached", "--name-only", "--diff-filter=ACMR") if staged else git("ls-files", "--cached", "--others", "--exclude-standard")
    return [line for line in out.splitlines() if line]


def read(path, staged):
    if staged:
        return git("show", f":{path}")
    file = ROOT / path
    return file.read_text(encoding="utf-8", errors="replace") if file.is_file() else ""


def load_terms():
    if not TERMS_FILE.exists():
        return []
    patterns = []
    for line in TERMS_FILE.read_text(encoding="utf-8").splitlines():
        term = line.strip()
        if not term or term.startswith("#"):
            continue
        flags = re.I
        if term.startswith("cs:"):
            term, flags = term[3:].strip(), 0
        patterns.append((term, re.compile(rf"(?<!\w){re.escape(term)}(?!\w)", flags)))
    return patterns


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--staged", action="store_true", help="check staged files only")
    args = parser.parse_args()

    terms = load_terms()
    findings = []
    for path in changed_files(args.staged):
        if path.startswith(PERSONAL_DIRS) and pathlib.PurePosixPath(path).name != "README.md":
            findings.append(f"{path}: file in a personal folder")
            continue
        text = read(path, args.staged)
        # Binary files (fonts, images) embed their makers' addresses in metadata: term check only.
        skip_email = pathlib.PurePosixPath(path).name in LICENCE_FILES or "\x00" in text
        for number, line in enumerate(text.splitlines(), 1):
            for term, pattern in terms:
                if pattern.search(line):
                    findings.append(f"{path}:{number}: personal term '{term}'")
            for email in [] if skip_email else EMAIL.findall(line):
                if not SAFE_EMAIL.search(email):
                    findings.append(f"{path}:{number}: email address '{email}'")
            if not skip_email and path != "tools/privacy_check.py" and not path.startswith("tests/"):
                if SECRET_TOKEN.search(line):
                    findings.append(f"{path}:{number}: secret/API token pattern")
                if USER_HOME_PATH.search(line):
                    findings.append(f"{path}:{number}: hardcoded personal home directory path")
                if FROZEN_CLAUDE_ARTIFACT.search(line):
                    findings.append(f"{path}:{number}: frozen claude.ai/artifact/ link (use offline study/ path)")

    if not TERMS_FILE.exists():
        print("note: no .privacy-terms file, so only paths and email addresses were checked", file=sys.stderr)
    if findings:
        print("Personal data found; nothing should be committed until it is removed:")
        print("\n".join(f"  {finding}" for finding in findings))
        return 1
    print("privacy check: clean")
    return 0


if __name__ == "__main__":
    sys.exit(main())
