#!/usr/bin/env python3
"""Resume checker: ATS parse tests plus the wording checks resume-scoring services run.

Rebuilds, in the open, the checks that Resume Worded, Jobscan, Rezi, Teal and
the parser-test pages (OpenResume) run, so a resume can be fixed before it is
uploaded anywhere. What each check is based on, and what no local tool can do,
is in framework/resume-checker.md.

It reads two things:
  * the .tex source, for exact bullets and sections (content checks);
  * the built PDF, the way a parser sees it: up to three text extractors (PyMuPDF,
    pdftotext, and pdf.js grouped the way OpenResume's parser groups text, after
    `bun install` in tools/pdfjs), fonts, symbols drawn from math fonts, page count,
    columns, and where each bullet's lines break.

and, optionally, keywords to compare against:
  * --jd FILE         one posting (Jobscan-style match: hard skills, title)
  * market (default)  every posting /scrape saved in 08-search/postings/ and every
                      03-applications/*/posting.md

Keywords are recognised from a built-in technology list (TECH_TERMS), the spelling
variants in ALIASES, and the skill names in 01-career-facts/skills.md.

It never rewrites anything: findings say what a scorer or parser would flag.
Fixes come from the career facts (01-career-facts), never from this tool, and
missing keywords that the facts cannot support are gaps, not edits.

Adapted from ai-job-search-workspace's personal checker.

Usage (from the workspace root):
  python tools/resume_check.py                        master resume (02-resume/)
  python tools/resume_check.py <company>_<role>       03-applications/<app>/ (uses its posting.md)
  python tools/resume_check.py --track <name>       a track base, 02-resume/tracks/<name>/ (tools/make_track.py)
  python tools/resume_check.py --tex T --pdf P [--jd JD] [--no-market] [--json] [--out FILE]
  --pages N   the page goal (default 1; 2 for a two-page template such as Europass)

The scores are this tool's own, out of 10 per category with the weights in
WEIGHTS; they approximate what the services reward and are not their numbers.
"""

import argparse
import glob
import os
import json
import math
import re
import shutil
import subprocess
import sys
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import wording_check as wc  # noqa: E402  machine-sounding words and shapes, shared with the cover-letter check

ROOT = Path(__file__).resolve().parent.parent
MASTER = ROOT / "02-resume"
APPS = ROOT / "03-applications"
POSTINGS = ROOT / "08-search" / "postings"
HARVEST_POSTINGS = Path(os.environ.get("JD_HARVEST_DIR") or ROOT / "08-search" / "harvest") / "postings"
SKILLS = ROOT / "01-career-facts" / "skills.md"
PDF_NAME = "resume.pdf"

WEIGHTS = {"ats": 0.25, "impact": 0.25, "brevity": 0.15, "style": 0.15, "sections": 0.05, "keywords": 0.15}

# ---------------------------------------------------------------- word lists
# Weak or duty-style openers that Resume Worded's "weak action verbs" check
# and most university career guides flag.
WEAK_VERBS = {
    "assisted", "helped", "worked", "participated", "involved", "responsible", "handled", "utilized", "used",
    "did", "made", "got", "tasked", "supported", "contributed", "aided", "tried", "attended", "learned",
}
PAST_IRREGULAR = {
    "built", "drove", "led", "ran", "wrote", "made", "took", "set", "brought", "won", "cut", "began", "grew",
    "rebuilt", "taught", "sought", "spent", "kept", "held", "found", "chose", "gave", "met", "oversaw", "undertook",
    "shipped", "rewrote", "overhauled",
}
STRONG_HINT = {"initiated", "drove", "owned", "designed", "architected", "launched", "spearheaded", "led", "founded"}
BUZZWORDS = {
    "synergy", "synergies", "passionate", "team player", "go-getter", "results-driven", "results-oriented",
    "detail-oriented", "hard-working", "hardworking", "self-starter", "dynamic", "rockstar", "ninja", "guru",
    "thought leader", "best-of-breed", "best in class", "world-class", "cutting-edge", "think outside the box",
    "proactive", "motivated", "excellent communication", "strategic thinker", "value add", "leverage",
    "leveraged", "leveraging", "seamless", "seamlessly", "robust", "innovative", "state-of-the-art",
}
FILLER = {
    "very", "really", "various", "several", "successfully", "effectively", "efficiently", "basically",
    "actually", "just", "quite", "numerous", "multiple", "etc", "et cetera", "in order to", "a variety of",
    "a number of", "responsible for", "duties included", "worked on",
}
PRONOUNS = {"i", "me", "my", "mine", "we", "our", "us", "myself"}
OUTCOME = re.compile(
    r"\b(so|reduc\w*|cut(ting)?|sav\w*|increas\w*|improv\w*|enabl\w*|eliminat\w*|remov\w*|became|fewer|faster|"
    r"never|retired|adopted|validated|surfaced|prevent\w*|lower\w*|raised|doubl\w*|halv\w*|unblock\w*|"
    r"clearing|cleared|resolv\w*|restor\w*|stopp\w*|replac\w*|automat\w*|allow\w*|let)\b|%|→|\bfrom\b.+\bto\b",
    re.I,
)
SOFT_SIGNALS = {
    "leadership": r"\b(led|lead|drove|owned|initiated|spearheaded|directed|headed)\b",
    "collaboration": r"\b(team|partnered|collaborat\w*|cross-functional|with (product|qa|ops|traders|clients))\b",
    "mentoring": r"\b(mentor\w*|coached|trained|onboard\w*|taught)\b",
    "communication": r"\b(present\w*|documented|wrote|demo\w*|explained|stakeholder\w*)\b",
    "ownership": r"\b(owned|end-to-end|from scratch|initiated|designed)\b",
    "adoption/impact": r"\b(adopted|rolled out|used by|production|clients?|users?)\b",
}
BRITISH = re.compile(
    r"\b\w*(isation|ising|ised|ise[sd]?|yse[sd]?|ysing|our|ours|ourite|ogue|tre|lled|lling)\b", re.I)
BRITISH_OK = {"our", "ours", "your", "four", "hour", "hours", "tour", "pour", "flour", "centre", "enterprise",
              "exercise", "expertise", "advertise", "advise", "revise", "supervise", "otherwise", "precise",
              "premise", "promise", "rise", "wise", "concise", "noise", "raise", "franchise", "compromise",
              "televise", "comprise", "surprise", "devise", "despise", "chastise", "improvise", "disguise",
              "likewise", "clockwise", "praise", "cruise", "poise", "paradise", "merchandise", "analogue",
              "catalogue", "dialogue", "theatre", "metre", "litre", "fulfilled", "filled", "killed", "skilled",
              "billed", "drilled", "rolled", "installed", "controlled", "polled", "pulled", "called", "stalled",
              "spelled", "enrolled", "compelled", "propelled", "excelled", "dispelled", "patrolled", "tolled",
              "rolling", "polling", "pulling", "calling", "filling", "killing", "billing", "drilling", "installing",
              "controlling", "spelling", "selling", "telling", "falling", "scrolling", "stalling", "throttling",
              "modelling", "labelled", "travelled", "cancelled", "signalling", "levelled", "favour"}
KNOWN_ACRONYMS = {
    "SQL", "REST", "API", "APIS", "AWS", "GCP", "JSON", "XML", "HTML", "CSS", "CI", "CD", "UI", "UX", "AI", "ML",
    "PL", "JVM", "HTTP", "HTTPS", "SSH", "IT", "US", "UK", "EU", "PDF", "CEO", "CTO", "DB", "OS", "ID", "IDS",
    "MSC", "BS", "MS", "BSC", "BA", "MBA", "PHD", "NLP", "LLM", "LLMS", "SDK", "CLI", "JDK", "AES", "PR", "PRS",
    "SAAS", "QA", "HR", "KPI", "KPIS", "ETL", "GPU", "CPU", "RAM", "TCP", "IP", "DNS", "VPN", "SSO", "OAUTH",
}
SECTION_STANDARD = {
    "experience", "work experience", "professional experience", "employment", "employment history",
    "education", "skills", "technical skills", "projects", "certifications", "publications", "awards",
    "summary", "professional summary", "volunteer", "volunteering", "languages", "achievements",
}
SECTION_UNNEEDED = {"references", "objective", "hobbies", "interests", "personal details", "declaration"}
MATH_FONT = re.compile(r"CMSY|CMMI|CMEX|MSAM|MSBM|Symbol|LMMath|Math", re.I)

# Different spellings of the same skill, so a keyword counts once and an
# exact-form mismatch can be shown (Jobscan matches exact forms).
ALIASES = {
    "REST": ["REST", "REST API", "REST APIs", "RESTful", "RESTful APIs"],
    "Spring Boot": ["Spring Boot", "SpringBoot"],
    "Kubernetes": ["Kubernetes", "K8s"],
    "PostgreSQL": ["PostgreSQL", "Postgres"],
    "GCP": ["GCP", "Google Cloud", "Google Cloud Platform"],
    "AWS": ["AWS", "Amazon Web Services"],
    "Azure": ["Azure", "Microsoft Azure"],
    "CI/CD": ["CI/CD", "CI / CD", "continuous integration", "continuous delivery", "continuous deployment"],
    "JavaScript": ["JavaScript", "Javascript"],
    "TypeScript": ["TypeScript", "Typescript"],
    "Node.js": ["Node.js", "NodeJS", "Node"],
    "Go": ["Go", "Golang"],
    "Oracle": ["Oracle", "Oracle SQL", "Oracle Database", "PL/SQL"],
    "Microservices": ["microservices", "microservice", "micro-services"],
    "Git": ["Git"],
    "Claude Code": ["Claude Code"],
    "MCP": ["MCP", "Model Context Protocol", "MCP server", "MCP servers"],
    "LLM": ["LLM", "LLMs", "large language model", "large language models"],
    "Generative AI": ["Generative AI", "GenAI", "Gen AI"],
    "Agile": ["Agile", "Scrum"],
    "Linux": ["Linux", "Unix"],
    "C#": ["C#", ".NET", "dotnet"],
    "Machine Learning": ["machine learning", "ML"],
}

# Technologies and practices postings commonly ask for: the keyword vocabulary for
# posting and market matching, together with ALIASES and the candidate's skills.md.
# Add terms for your field here (or pass --terms FILE, one term per line).
TECH_TERMS = [
    "Java", "Kotlin", "Scala", "Python", "C++", "Rust", "Ruby", "PHP", "Swift", "Objective-C", "MATLAB",
    "SQL", "PL/SQL", "Bash", "PowerShell", "HTML", "CSS", "Sass", "Dart", "Elixir", "Haskell", "Perl",
    "Spring", "Hibernate", "JPA", "Quarkus", "Micronaut", "Django", "Flask", "FastAPI", "Rails", "Laravel",
    "Express", "NestJS", "Next.js", "React", "Angular", "Vue", "Svelte", "Redux", "Flutter", "React Native",
    "GraphQL", "gRPC", "SOAP", "WebSockets", "OpenAPI", "Swagger",
    "MySQL", "SQL Server", "MongoDB", "Cassandra", "Redis", "DynamoDB", "Elasticsearch", "OpenSearch", "Snowflake",
    "BigQuery", "Redshift", "Databricks", "Spark", "Hadoop", "Airflow", "dbt", "Flink", "Kafka", "RabbitMQ",
    "ActiveMQ", "MQ", "SQS", "Pub/Sub", "Liquibase", "Flyway", "NoSQL",
    "Docker", "Kubernetes", "OpenShift", "Helm", "Terraform", "Ansible", "CloudFormation", "Pulumi", "Jenkins",
    "GitHub Actions", "GitLab CI", "Azure DevOps", "Argo CD", "Maven", "Gradle", "npm", "Bitbucket", "Jira",
    "Lambda", "EC2", "S3", "ECS", "EKS", "AKS", "GKE", "Serverless",
    "Prometheus", "Grafana", "Datadog", "Splunk", "Dynatrace", "New Relic", "ELK", "OpenTelemetry", "CloudWatch",
    "JUnit", "Mockito", "TestNG", "pytest", "Jest", "Cypress", "Playwright", "Selenium", "WireMock", "Postman",
    "TDD", "BDD", "Unit testing", "Integration testing",
    "Snyk", "SonarQube", "OWASP", "HashiCorp Vault", "OAuth", "JWT", "SAML", "TLS",
    "Event-driven", "Distributed systems", "Multithreading", "Concurrency", "Low latency", "High availability",
    "Design patterns", "System design", "Data structures", "Algorithms", "Object-oriented",
    "Pandas", "NumPy", "scikit-learn", "TensorFlow", "PyTorch", "Hugging Face", "LangChain", "LlamaIndex",
    "RAG", "Vector database", "Prompt engineering", "Fine-tuning", "MLOps", "NLP", "Computer vision",
    "OpenAI", "Anthropic", "Copilot", "Agentic AI",
    "FIX", "Fintech", "Capital markets",
    "Kanban", "DevOps", "SRE",
]


# ---------------------------------------------------------------- source parsing

def detex(s: str) -> str:
    s = re.sub(r"\\textbar(\{\})?", " | ", s).replace("\\abt", "~").replace("\\textasciitilde", "~")
    s = re.sub(r"\\[vh]space\*?\{[^}]*\}", " ", s)
    s = s.replace("$\\sim$", "~").replace("$|$", "|").replace("$\\rightarrow$", "→")
    s = s.replace("---", "—").replace("--", "–").replace("\\$", "$").replace("\\%", "%").replace("\\&", "&")
    s = s.replace("\\_", "_").replace("\\#", "#").replace("``", '"').replace("''", '"')
    s = re.sub(r"\\(?:fontsize\{[^}]*\}\{[^}]*\}|[vh]space\*?\{[^}]*\})", "", s)   # layout, not text ("1pt", "11pt13pt")
    for _ in range(4):
        s = re.sub(r"\\(?:textbf|textit|emph|underline|text|mbox|latoRegular|href\{[^}]*\})\{([^{}]*)\}", r"\1", s)
    s = re.sub(r"\\[a-zA-Z]+\*?(\[[^\]]*\])?", "", s)
    s = s.replace("{", "").replace("}", "").replace("~", "~")
    return re.sub(r"\s+", " ", s).strip()


def parse_tex(path: Path) -> dict:
    src = path.read_text(encoding="utf-8")
    src = re.sub(r"(?m)(?<!\\)%.*$", "", src)
    doc = {"sections": [], "roles": [], "skills": {}, "education": [], "headline": None, "contact": None, "summary": None}
    m = re.search(r"\\section\{(?:Professional )?(?:Summary|Profile)\}(.*?)(?=\\section\{|\\end\{document\})", src, re.S)
    if m:
        doc["summary"] = detex(m.group(1)) or None
    m_rh = re.search(r"\\resumeHeader\s*\{([^}]*)\}\s*\{([^}]*)\}\s*\{((?:[^{}]|\{[^{}]*\})*)\}", src, re.S)
    if m_rh:
        doc["name"] = detex(m_rh.group(1)) or None
        doc["headline"] = detex(m_rh.group(2)) or None
        doc["contact"] = detex(m_rh.group(3)) or None
    else:
        m = re.search(r"\\begin\{center\}(.*?)\\end\{center\}", src, re.S)
        if m:
            head = m.group(1)
            for k, v in re.findall(r"\\newcommand\{\\(your\w+|\w+UserName)\}\{([^}]*)\}", src):
                head = head.replace("\\" + k, v)
            lines = [detex(x) for x in re.split(r"\\\\", head)]
            lines = [x for x in lines if x]
            doc["name"] = lines[0] if lines else None
            doc["headline"] = lines[1] if len(lines) > 1 else None
            doc["contact"] = " ".join(lines[2:]) if len(lines) > 2 else None
    role, group = None, None
    for tok in re.finditer(
            r"\\section\{([^}]*)\}|\\(?:resumeHeading|roleHeading)\{([^}]*)\}\{([^}]*)\}\{([^}]*)\}\{([^}]*)\}|\\jobProject\{((?:[^{}]|\{[^}]*\})*)\}"
            r"|\\item\s+(.+)|\\(?:singleItem|skillRow)\{([^}]*)\}\{([^}]*)\}|\\(?:educationHeading|eduHeading)\{([^}]*)\}\{([^}]*)\}\{([^}]*)\}\{([^}]*)\}",
            src):
        g = tok.groups()
        if g[0] is not None:
            doc["sections"].append(detex(g[0]))
        elif g[1] is not None:
            role = {"company": detex(g[1]), "title": detex(g[2]), "location": detex(g[3]), "dates": detex(g[4]),
                    "groups": [{"heading": None, "bullets": []}]}
            doc["roles"].append(role)
            group = role["groups"][0]
        elif g[5] is not None and role:
            group = {"heading": detex(g[5]), "bullets": []}
            if not role["groups"][0]["bullets"] and role["groups"][0]["heading"] is None:
                role["groups"][0] = group
            else:
                role["groups"].append(group)
        elif g[6] is not None and group is not None:
            group["bullets"].append(detex(g[6]))
        elif g[7] is not None:
            # commas inside brackets belong to the item: "Java (8, 11)" is one skill
            doc["skills"][detex(g[7]).rstrip(":")] = [x.strip() for x in re.split(r",(?![^()]*\))", detex(g[8]))]
        elif g[9] is not None:
            doc["education"].append({"school": detex(g[9]), "degree": detex(g[10]), "location": detex(g[11]), "dates": detex(g[12])})
    return doc


# ---------------------------------------------------------------- PDF

def parse_overfull_log(log_path: Path | None, threshold_pt: float = 1.0) -> list[dict]:
    """Parse XeLaTeX/LuaLaTeX build .log for Overfull \\hbox margin overflows (> threshold_pt)."""
    if not log_path or not log_path.exists():
        return []
    hits: list[dict] = []
    txt = log_path.read_text(encoding="utf-8", errors="replace")
    for m in re.finditer(r"Overfull \\hbox \(([0-9.]+)pt too wide\)[^\n]*", txt):
        pts = float(m.group(1))
        if pts > threshold_pt:
            hits.append({"pt": pts, "line": m.group(0).strip()})
    return hits


def _pymupdf_openresume_text(doc) -> str:
    """Pure-Python OpenResume-style line grouping via PyMuPDF rawdict non-space glyph gaps (zero Node/Bun)."""
    page_lines: list[str] = []
    for page in doc:
        raw = page.get_text("rawdict")
        for blk in raw.get("blocks", []):
            for ln in blk.get("lines", []):
                glyphs: list[tuple[float, float, str, float]] = []
                for sp in ln.get("spans", []):
                    sz = float(sp.get("size", 10.0))
                    for ch in sp.get("chars", []):
                        c = ch.get("c", "")
                        if c and not c.isspace():
                            x0, _, x1, _ = ch["bbox"]
                            glyphs.append((x0, x1, c, sz))
                if not glyphs:
                    continue
                glyphs.sort(key=lambda g: g[0])
                out_chars = [glyphs[0][2]]
                for i in range(1, len(glyphs)):
                    px0, px1, _, psz = glyphs[i - 1]
                    cx0, cx1, cc, csz = glyphs[i]
                    gap = cx0 - px1
                    # Calibrated against OpenResume pdf.js spacing threshold (~0.18 * font_size)
                    if gap >= max(1.4, min(psz, csz) * 0.18):
                        out_chars.append(" ")
                    out_chars.append(cc)
                page_lines.append("".join(out_chars))
    return "\n".join(page_lines)


def pdf_info(pdf: Path) -> dict:
    out = {"extractors": {}, "pages": None, "fonts": [], "math_glyphs": [], "min_font": None, "images": 0,
           "columns": False, "bullet_lines": [], "overfull_hboxes": []}
    try:
        import pymupdf as fitz
    except ImportError:
        fitz = None
    if fitz:
        d = fitz.open(pdf)
        out["pages"] = d.page_count
        texts, sizes, fonts, glyphs = [], Counter(), {}, Counter()
        lines_all = []
        for page in d:
            texts.append(page.get_text("text"))
            out["images"] += len(page.get_images())
            lefts = []
            for b in page.get_text("dict")["blocks"]:
                for ln in b.get("lines", []):
                    t = "".join(s["text"] for s in ln["spans"])
                    if t.strip():
                        lines_all.append((page.number, ln["bbox"], t))
                        lefts.append(round(ln["bbox"][0]))
                    for s in ln["spans"]:
                        if s["text"].strip():
                            sizes[round(s["size"], 1)] += len(s["text"])
                            fonts.setdefault(s["font"], 0)
                            fonts[s["font"]] += len(s["text"])
                            if MATH_FONT.search(s["font"]):
                                for ch in s["text"].strip():
                                    glyphs[(ch, s["font"])] += 1
            w = page.rect.width
            right = sum(1 for _, bb, t in lines_all if _ == page.number and bb[0] > w * 0.45 and len(t.strip()) > 45)
            if lefts and right / len(lefts) > 0.2:
                out["columns"] = True
        out["extractors"]["pymupdf"] = "\n".join(texts)
        out["extractors"]["pymupdf (OpenResume rawdict)"] = _pymupdf_openresume_text(d)
        out["min_font"] = min((s for s, n in sizes.items() if n > 40), default=None)
        out["font_sizes"] = dict(sizes.most_common(8))
        out["fonts"] = sorted(fonts, key=lambda f: -fonts[f])
        out["math_glyphs"] = [{"char": c, "font": f, "count": n} for (c, f), n in glyphs.most_common()]
        out["lines"] = lines_all
        d.close()
    # Optional log check alongside built PDF (build/<app>/resume.log or <pdf>.log)
    for cand_log in (pdf.with_suffix(".log"), ROOT / "build" / pdf.parent.name / "resume.log"):
        if cand_log.exists():
            out["overfull_hboxes"] = parse_overfull_log(cand_log)
            break
    # pdf.js grouped the way OpenResume's parser groups text (tools/pdfjs/);
    # run `bun install` in tools/pdfjs once to enable it.
    script = ROOT / "tools" / "pdfjs" / "openresume_text.mjs"
    if (script.parent / "node_modules" / "pdfjs-dist").is_dir() and shutil.which("bun"):
        p = subprocess.run([shutil.which("bun"), str(script), str(pdf)], capture_output=True)
        if p.returncode == 0:
            out["extractors"]["pdf.js (OpenResume grouping)"] = p.stdout.decode("utf-8", "replace")
    exe = shutil.which("pdftotext")
    if exe:
        for mode, flag in (("pdftotext", []), ("pdftotext -layout", ["-layout"])):
            p = subprocess.run([exe, *flag, "-enc", "UTF-8", str(pdf), "-"], capture_output=True)
            if p.returncode == 0:
                out["extractors"][mode] = p.stdout.decode("utf-8", "replace")
        if out["pages"] is None:
            p = subprocess.run([shutil.which("pdfinfo") or "pdfinfo", str(pdf)], capture_output=True)
            m = re.search(rb"Pages:\s+(\d+)", p.stdout)
            out["pages"] = int(m.group(1)) if m else None
    return out


def pdf_text(pdf: Path) -> str:
    """The text layer a parser indexes: PyMuPDF, else pdftotext."""
    try:
        import pymupdf as fitz
        return "\n".join(p.get_text("text") for p in fitz.open(pdf))
    except ImportError:
        exe = shutil.which("pdftotext")
        if not exe:
            sys.exit("needs PyMuPDF or pdftotext to read the PDF")
        return subprocess.run([exe, "-enc", "UTF-8", str(pdf), "-"], capture_output=True).stdout.decode("utf-8", "replace")


def version_label(text: str) -> str:
    """A resume version's name: a hash of its text layer, so the same words get the same label."""
    import hashlib
    return "v-" + hashlib.sha256(re.sub(r"\s+", " ", text).strip().encode("utf-8")).hexdigest()[:8]


def words(text: str) -> list[str]:
    return re.findall(r"[A-Za-z][A-Za-z'’\-]*", text)


def glued_words(extracted: str, reference_vocab: set[str]) -> list[str]:
    """Tokens a parser produced by running two words together ("forthe")."""
    found = set()
    for tok in re.findall(r"[a-z]{4,}", extracted.lower()):
        if tok in reference_vocab:
            continue
        for i in range(2, len(tok) - 1):
            if tok[:i] in reference_vocab and tok[i:] in reference_vocab:
                found.add(f"{tok} ({tok[:i]} {tok[i:]})")
                break
    return sorted(found)


# ---------------------------------------------------------------- keywords

# Words that turn up in extracted tech stacks but are ordinary English or too
# generic to be a searchable skill.
NOT_SKILLS = {"impact", "make", "nice", "express", "databases", "database", "http", "https", "api", "apis", "design",
              "testing", "cloud", "security", "data", "code", "web", "mobile", "backend", "frontend", "software",
              "engineering", "development", "programming", "tools", "systems", "platform", "excel", "word", "office",
              "google", "microsoft"}


def term_regex(term: str) -> re.Pattern:
    esc = re.escape(term)
    if term == "Go":   # the language, not the verb: "Go," "Go/" "Go (Golang)" "Go and"
        return re.compile(r"(?<![\w-])Go(?=\s*[,/)]|\s+(?:and|or)\b|lang)")
    # Short or capitalised names match case-sensitively ("Make", "Express"
    # and "NICE" are names only when written that way).
    flags = 0 if len(term) <= 3 or (any(c.isupper() for c in term) and len(term) <= 8) else re.I
    return re.compile(rf"(?<![\w+#./-]){esc}(?![\w+#]|\.\w)", flags)


def canonical_terms(vocab: list[str]) -> dict[str, list[str]]:
    """canonical -> spellings; terms that are aliases of another collapse into it."""
    alias_of = {a.lower(): k for k, al in ALIASES.items() for a in al}
    out, by_lower = defaultdict(set), {}
    for t in vocab:
        if t.lower() in NOT_SKILLS:
            continue
        k = alias_of.get(t.lower(), t)
        k = by_lower.setdefault(k.lower(), k)   # "JIRA" and "Jira" are one skill; searches ignore case
        out[k].add(t)
    for k in list(out):
        out[k].update(ALIASES.get(k, []))
    # the canonical form first, then longer spellings before shorter ones
    return {k: sorted(v, key=lambda x: (x != k, -len(x))) for k, v in out.items()}


def find_term(text: str, spellings: list[str]) -> str | None:
    """The form the text actually uses, or None."""
    for s in spellings:
        m = term_regex(s).search(text)
        if m:
            return m.group(0)
    return None


EXTRA_TERMS: list[str] = []  # --terms FILE


def skill_names() -> list[str]:
    """First column of the skills table in 01-career-facts/skills.md (the candidate's own vocabulary)."""
    if not SKILLS.is_file():
        return []
    out = []
    for line in SKILLS.read_text(encoding="utf-8", errors="replace").splitlines():
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if len(cells) >= 3 and line.lstrip().startswith("|") and cells[0] and not set(cells[0]) <= set("-: ") \
                and cells[0].lower() not in ("skill", "level"):
            out.append(re.sub(r"[`*]", "", cells[0]))
    return out


def vocabulary() -> list[str]:
    seen, out = set(), []
    for t in list(ALIASES) + TECH_TERMS + skill_names() + EXTRA_TERMS:
        if t and 1 <= len(t) <= 40 and t.lower() not in seen:
            seen.add(t.lower())
            out.append(t)
    return out


def posting_body(text: str) -> str:
    """Saved postings carry header lines (URL, Title, ...) before a "---" line or a blank line."""
    parts = re.split(r"(?m)^-{3,}\s*$", text, maxsplit=1)
    return parts[1] if len(parts) == 2 and len(parts[1]) > 200 else text


def saved_posting_files() -> list[str]:
    """Every posting the workspace saved (/scrape, /harvest, /apply), one file per URL."""
    files = sorted(glob.glob(str(POSTINGS / "**" / "*.txt"), recursive=True)
                   + glob.glob(str(HARVEST_POSTINGS / "*.txt")) + glob.glob(str(APPS / "*" / "posting.md")))
    out, urls = [], set()
    for f in files:
        try:
            with open(f, encoding="utf-8", errors="replace") as fh:
                head = fh.read(600)
        except OSError:
            continue
        m = re.search(r"(?im)^(?:URL|Source):\s*(\S+)", head)
        url = m.group(1).rstrip("/").lower() if m else None
        if url and url in urls:
            continue
        if url:
            urls.add(url)
        out.append(f)
    return out


def market_terms(min_postings: int = 3) -> tuple[Counter, int]:
    files = saved_posting_files()
    terms = canonical_terms(vocabulary())
    c = Counter()
    for f in files:
        try:
            text = posting_body(Path(f).read_text(encoding="utf-8", errors="replace"))
        except OSError:
            continue
        c.update(canon for canon, spell in terms.items() if find_term(text, spell))
    return Counter({t: n for t, n in c.items() if n >= min_postings}), len(files)


# ---------------------------------------------------------------- checks

class Report:
    def __init__(self):
        self.findings = []   # (category, severity, check, message)
        self.data = {}

    def add(self, cat, sev, check, msg):
        self.findings.append({"category": cat, "severity": sev, "check": check, "message": msg})


SEV_COST = {"high": 2.0, "medium": 1.0, "low": 0.4, "info": 0.0}


def metric_numbers(b: str) -> list[str]:
    s = re.sub(r"\b(Java|AES|SHA|Python|Spring|Angular|Vue|React|v|Java SE|Oracle|ISO|HTTP)[\s-]?\d+(\.\d+)?\b", "", b)
    s = re.sub(r"\b(19|20)\d{2}\b", "", s)
    return re.findall(r"[~$]?\d[\d,.]*\s?(?:%|k|K|M|B|MB|GB|TB|x|\+)?", s)


def is_past(verb: str) -> bool:
    v = verb.lower()
    return v.endswith("ed") or v in PAST_IRREGULAR


MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split()
DATE_RANGE = re.compile(r"(?:([A-Za-z]{3})[a-z]*\.?\s+)?((?:19|20)\d{2})\s*(?:-|–|—|to)\s*"
                        r"(?:(?:([A-Za-z]{3})[a-z]*\.?\s+)?((?:19|20)\d{2})|(present|current|now))", re.I)


def month_span(dates: str, today: date) -> tuple[int, int] | None:
    """(start, end) as month numbers (year*12 + month) from 'Jan 2023 - Oct 2026'; None if unparsable.
    A missing month counts as January for a start and December for an end."""
    m = DATE_RANGE.search(dates or "")
    if not m:
        return None
    mon = lambda s, default: MONTHS.index(s.lower()) + 1 if s and s.lower() in MONTHS else default
    a = int(m.group(2)) * 12 + mon(m.group(1), 1)
    b = today.year * 12 + today.month if m.group(5) else int(m.group(4)) * 12 + mon(m.group(3), 12)
    return (a, b) if b >= a else None


def experience_months(roles: list[dict], today: date) -> tuple[int, list[tuple[str, int]]]:
    """Net months across roles (overlaps counted once, both end months included, the way
    Textkernel/Sovren sum position intervals) and the gaps between them as (label, months)."""
    spans = sorted(s for s in (month_span(r["dates"], today) for r in roles) if s)
    total, gaps, cur = 0, [], None
    for a, b in spans:
        if cur and a <= cur[1] + 1:
            cur[1] = max(cur[1], b)
            continue
        if cur:
            total += cur[1] - cur[0] + 1
            gaps.append((f"{MONTHS[(cur[1] - 1) % 12].title()} {(cur[1] - 1) // 12} to "
                         f"{MONTHS[(a - 1) % 12].title()} {(a - 1) // 12}", a - cur[1] - 1))
        cur = [a, b]
    if cur:
        total += cur[1] - cur[0] + 1
    return total, gaps


def placement(text_parts: dict, spellings: list[str]) -> list[str]:
    """Where a term sits: headline, summary, skills, bullet, bullet+number (a bullet that also carries a metric)."""
    where = []
    for part in ("headline", "summary", "skills"):
        if text_parts.get(part) and find_term(text_parts[part], spellings):
            where.append(part)
    hits = [b for b in text_parts.get("bullets", []) if find_term(b, spellings)]
    if any(re.search(r"\d", "".join(metric_numbers(b))) for b in hits):
        where.append("bullet+number")
    elif hits:
        where.append("bullet")
    return where


VERSION_ANCHOR = re.compile(r"\b(Java|Python|Spring|Angular|React|Node|Vue|PHP|\.NET|C#)\s?\d+(\.\d+)?\b")


def expanded(acr: str, text: str) -> bool:
    """Spelled out as 'request for quote (RFQ)' or 'RFQ (request for quote)'; a parenthesised list
    of acronyms such as '(DNA, RMA, RFQ)' is not an expansion."""
    return bool(re.search(rf"[a-z]\w*\)?\s*\(\s*{acr}\s*\)|\b{acr}\s*\(\s*[a-z]", text))


def check(doc: dict, pdf: dict, jd_text: str | None, use_market: bool, today: date, max_pages: int = 1) -> Report:
    r = Report()
    bullets = [(role, g, b) for role in doc["roles"] for g in role["groups"] for b in g["bullets"]]
    all_text = "\n".join([doc.get("headline") or "", doc.get("summary") or ""] + [b for _, _, b in bullets]
                         + [f"{k}: {', '.join(v)}" for k, v in doc["skills"].items()]
                         + [f"{e['degree']} {e['school']}" for e in doc["education"]])
    vocab = {w.lower().replace("’", "'") for w in words(all_text + " " + " ".join(
        [doc.get("name") or "", doc.get("contact") or ""] + [x["company"] + " " + x["title"] + " " + x["location"] for x in doc["roles"]]
        + [g["heading"] or "" for x in doc["roles"] for g in x["groups"]] + doc["sections"]))}
    vocab |= {p for w in list(vocab) for p in re.split(r"[-']", w) if len(p) > 1}
    vocab |= {"a", "an", "of", "to", "in", "on", "by", "for", "the", "and", "or", "as", "at", "it", "its", "is"}

    # ---- ATS parse
    ex = pdf["extractors"]
    if not ex:
        r.add("ats", "high", "Text layer", "No extractor available (install PyMuPDF or poppler's pdftotext); parse checks skipped.")
    glyphs_seen: set[str] = set()
    for name, text in ex.items():
        if "(cid:" in text or "\ufffd" in text:
            r.add("ats", "high", "Text layer", f"{name}: unreadable glyphs ((cid:..) or U+FFFD) in the text layer.")
        for g in wc.glyph_issues(text):
            if g not in glyphs_seen:  # once per resume, not once per extractor
                glyphs_seen.add(g)
                r.add("ats", "high" if "ligature" in g else "low", "Text layer", f"{name}: {g}.")
        # Sans-serif capital I and lower-case l can share a glyph shape; a bad font subset makes "AI" extract as "Al".
        if re.search(r"\bAI\b", all_text) and not re.search(r"\bAl\b", all_text) and re.search(r"\bAl\b", text):
            r.add("ats", "high", "Text layer", f"{name}: 'AI' extracts as 'Al' (lower-case L), so searches for 'AI' miss it.")
        glued = glued_words(text, vocab)
        if glued:
            r.add("ats", "medium", "Word spacing",
                  f"{name} runs words together in {len(glued)} place(s): {', '.join(glued[:8])}. A parser using the same "
                  "spacing rule indexes the fused token, so those words can't be searched.")
    if pdf["math_glyphs"]:
        g = ", ".join(f"'{x['char']}' x{x['count']} ({x['font']})" for x in pdf["math_glyphs"])
        dropped = [x["char"] for x in pdf["math_glyphs"] if any(x["char"] not in t for t in ex.values())]
        r.add("ats", "medium", "Symbols from math fonts",
              f"Symbols drawn from a math font: {g}. Parsers map these inconsistently; Resume Worded's import dropped "
              "'∼' and replaced '→' with '/'. Use text characters ('about', '~', 'to') instead."
              + (f" Already missing from at least one extractor: {''.join(sorted(set(dropped)))}." if dropped else ""))
    if pdf["pages"] and pdf["pages"] > max_pages:
        r.add("ats", "high", "Page count", f"{pdf['pages']} pages; the goal is {max_pages} (framework/resume-rules.md rule 6).")
    if pdf["columns"]:
        r.add("ats", "medium", "Layout", "Many lines start mid-page: a two-column layout, which parsers read in the wrong order.")
    if pdf["images"]:
        r.add("ats", "low", "Images", f"{pdf['images']} image(s); text inside images is invisible to a parser.")
    if pdf.get("min_font") and pdf["min_font"] < 9.5:
        r.add("ats", "low", "Font size", f"Smallest common font size is {pdf['min_font']}pt; guides ask for 10pt or more.")
    contact = doc.get("contact") or ""
    some = next(iter(ex.values()), "")
    segments = [x.strip() for x in re.split(r"\||•|·", contact) if x.strip()]
    place = next((x for x in segments if not re.search(r"@|\d|/|\.(com|dev|io|me|org|net)\b", x)), None)
    for label, pat in (("email", r"[\w.+-]+@[\w-]+\.[\w.]+"), ("phone", r"\+?\d[\d\s().-]{6,}\d"),
                       ("LinkedIn URL", r"linkedin\.com/in/[\w-]+"),
                       ("location (city)", re.escape(place) if place else r"(?!x)x")):
        if not re.search(pat, some or contact):
            r.add("ats", "high" if label in ("email", "phone") else "medium", "Contact details",
                  f"No {label} found as literal text in the extracted layer.")
    for role in doc["roles"]:
        if not re.search(r"\b(19|20)\d{2}\b", role["dates"]):
            r.add("ats", "medium", "Dates",
                  f"'{role['dates']}' ({role['company']}) has no four-digit year. Parsers that look for a year "
                  "(OpenResume's rule: four digits starting 19 or 20) can't date the role. Write the year in full, e.g. 'Jan 2023'.")
    for e in doc["education"]:
        if not re.search(r"\b(19|20)\d{2}\b", e["dates"]):
            r.add("ats", "medium", "Dates", f"'{e['dates']}' ({e['school']}) has no four-digit year.")
    dashed = [x["dates"] for x in doc["roles"] + doc["education"] if re.search(r"[–—]", x["dates"] or "")]
    if dashed:
        r.add("ats", "low", "Date dashes",
              f"{len(dashed)} date range(s) use an en or em dash (e.g. '{dashed[0]}'; LaTeX turns '--' into one). "
              "A Workday import has been seen dropping a date written that way; a plain hyphen ('Jan 2023 - Oct 2026') "
              "parses everywhere.")
    date_styles = {re.sub(r"[A-Za-z]{3,}", "Mon", re.sub(r"\d", "9", re.sub(r"(?i)\b(present|current|now)\b", "Jan 2000", x["dates"])))
                   for x in doc["roles"] + doc["education"]}
    with_month = {s for s in date_styles if "Mon" in s}
    if len(with_month) > 1:
        r.add("style", "low", "Dates", f"Mixed date formats: {sorted(with_month)}.")
    year_only = [x["dates"] for x in doc["roles"] + doc["education"]
                 if re.search(r"\b(19|20)\d{2}\b", x["dates"]) and not re.search(r"[A-Za-z]{3}", x["dates"])]
    if with_month and year_only:
        r.add("ats", "low", "Dates",
              f"{', '.join(repr(y) for y in year_only)} give years only while other entries give months. Parsers that "
              "normalise dates default a missing month to January, which can shift a span by up to 11 months; add the "
              "real months (ask, don't guess).")
    for s in doc["sections"]:
        sl = s.lower()
        if sl in SECTION_UNNEEDED:
            r.add("sections", "medium", "Unnecessary section", f"'{s}' is a section recruiters and scorers flag as unneeded.")
        elif sl not in SECTION_STANDARD:
            r.add("ats", "low", "Section headings", f"'{s}' is not a standard heading; parsers file sections by known names.")
    for role in doc["roles"]:
        heads = [g["heading"] for g in role["groups"] if g["heading"]]
        if heads:
            r.add("ats", "medium", "Sub-headings",
                  f"{len(heads)} undated sub-heading(s) inside {role['company']} ({'; '.join(repr(h) for h in heads)}). "
                  "They are not a section, title or date: a Resume Worded import dropped a project sub-heading this way, "
                  "and position parsers (Workday, Greenhouse, iCIMS per published parser write-ups; not tested here) can "
                  "read an undated line under a job as a new position without dates, cutting the bullets after it from "
                  "the job or shortening computed experience. Keep their keywords in the bullets; track variants can "
                  "drop them (tools/make_track.py).")

    # ---- per-bullet content
    first_verbs = Counter()
    rows = []
    pdf_lines = bullet_line_counts(pdf, [b for _, _, b in bullets])
    for i, (role, g, b) in enumerate(bullets):
        w = words(b)
        first = w[0] if w else ""
        first_verbs[first.lower()] += 1
        nums = [n for n in metric_numbers(b) if re.search(r"\d", n)]
        issues = []
        span = re.split(r"\s[-–—]\s|\s?–\s?|\bto\b", role["dates"])
        ended = span[-1].strip() if len(span) > 1 else ""
        current = bool(re.search(r"present|current|now", ended, re.I)) or end_after(ended, today)
        if first.lower() in WEAK_VERBS:
            issues.append(f"weak opener '{first}'")
        if not current and not is_past(first):
            issues.append(f"'{first}' is not past tense for a past role")
        low = " " + b.lower() + " "
        bz = sorted(x for x in BUZZWORDS if re.search(rf"\b{re.escape(x)}\b", low))
        fl = sorted(x for x in FILLER if re.search(rf"\b{re.escape(x)}\b", low))
        pr = sorted({x for x in re.findall(r"\b\w+\b", low) if x in PRONOUNS})
        if bz:
            issues.append("buzzwords: " + ", ".join(bz))
        if fl:
            issues.append("filler: " + ", ".join(fl))
        if pr:
            issues.append("pronouns: " + ", ".join(pr))
        if re.search(r"\b(was|were|been|being|is|are)\s+\w+(ed|en)\b", low):
            issues.append("passive voice")
        if "—" in b:
            issues.append("em dash (framework/resume-rules.md: remove)")
        ai = [t for t in wc.tells(b) if t not in bz]
        if ai:
            issues.append("machine-sounding: " + ", ".join(ai))
        for shape in wc.constructions(b):
            issues.append(f"machine-sounding shape: {shape}")
        clauses = b.count(";") + b.count("(") + b.count(":")
        if clauses >= 3:
            issues.append(f"{clauses} colons/semicolons/parentheses: hard to skim")
        has_outcome = bool(OUTCOME.search(b))
        lines, last = pdf_lines[i] if pdf_lines else (max(1, math.ceil(len(b) / 118)), None)
        rows.append({"n": i + 1, "role": role["company"], "group": g["heading"], "words": len(w), "lines": lines,
                     "last_line_words": len(words(last)) if last and lines > 1 else None,
                     "metrics": len(nums), "outcome": has_outcome, "first": first, "issues": issues, "text": b})

    n = len(rows)
    r.data["bullets"] = rows
    quant = sum(1 for x in rows if x["metrics"])
    outcome = sum(1 for x in rows if x["outcome"])
    r.data["quantified_share"] = quant / n if n else 0
    if n and quant / n < 0.6:
        r.add("impact", "high" if quant / n < 0.4 else "medium", "Quantified impact",
              f"{quant} of {n} bullets carry a number ({round(100 * quant / n)}%). Scorers reward most bullets having one; "
              "add only numbers the fact ledger holds, and list the rest as questions.")
    no_out = [x["n"] for x in rows if not x["outcome"]]
    if no_out:
        r.add("impact", "medium" if len(no_out) > n / 3 else "low", "Accomplishment vs duty",
              f"Bullets {no_out} state what was built but no result (what changed, for whom, by how much).")
    tails = [x["n"] for x in rows if wc.ing_tail(x["text"])]
    if len(tails) >= 3:
        r.add("style", "low", "Wording",
              f"Bullets {tails} all end on a ', ...ing' clause. One is normal; a run of them is a rhythm generated "
              "text leans on. End some on the result instead (a full stop, then the outcome).")
    repeats = {v: c for v, c in first_verbs.items() if c > 2}
    if repeats:
        r.add("impact", "medium", "Repeated action verbs",
              "Openers used more than twice: " + ", ".join(f"'{v.title()}' x{c}" for v, c in sorted(repeats.items(), key=lambda kv: -kv[1]))
              + ". Resume Worded's unique-verbs check and recruiters both notice; vary them with true verbs.")
    weak = [x["n"] for x in rows if any(i.startswith("weak opener") for i in x["issues"])]
    if weak:
        r.add("impact", "medium", "Weak action verbs", f"Bullets {weak} open with a weak or duty verb.")
    strong = sum(1 for x in rows if x["first"].lower() in STRONG_HINT)
    soft = {k: len(re.findall(p, all_text, re.I)) for k, p in SOFT_SIGNALS.items()}
    r.data["soft_signals"] = soft
    missing_soft = [k for k, v in soft.items() if v == 0]
    if missing_soft:
        r.add("impact", "low", "Growth and soft-skill signals",
              f"No wording that shows {', '.join(missing_soft)}. Add only where it is true (see the knowledge base).")

    long3 = [x["n"] for x in rows if x["lines"] >= 3]
    if long3:
        r.add("brevity", "medium", "Bullet length",
              f"Bullets {long3} run to 3+ lines. Scorers and recruiters ask for one or two lines per bullet.")
    runts = [x["n"] for x in rows if x["last_line_words"] is not None and x["last_line_words"] <= 2]
    if runts:
        r.add("brevity", "medium", "Near-empty last line",
              f"Bullets {runts} end on a line holding one or two words. That line costs as much space as a full one "
              "(framework/resume-rules.md rule 9): trim words until the bullet ends on a full line, or fill the line "
              "with a true detail.")
    wordy = [x["n"] for x in rows if x["words"] > 32]
    if wordy:
        r.add("brevity", "low", "Bullet length", f"Bullets {wordy} have more than 32 words.")
    total_words = len(words(all_text))
    r.data["total_words"] = total_words
    if total_words > 700:
        r.add("brevity", "medium", "Total length", f"{total_words} words; one-page resumes usually land at 400-700.")
    per_group = [(role["company"], g["heading"], len(g["bullets"])) for role in doc["roles"] for g in role["groups"]]
    for comp, head, k in per_group:
        if k > 6:
            r.add("brevity", "medium", "Bullets per role", f"{comp}{' / ' + head if head else ''}: {k} bullets; keep 3-6 per role or project.")
        elif k < 2:
            r.add("brevity", "low", "Bullets per role", f"{comp}{' / ' + head if head else ''}: only {k} bullet.")
    if n > 16:
        r.add("brevity", "low", "Total bullets", f"{n} bullets on one page; 10-16 reads best.")

    for x in rows:
        for issue in x["issues"]:
            cat = "style" if any(issue.startswith(p) for p in ("buzz", "filler", "pron", "passive", "em dash", "'", "machine")) else \
                  "brevity" if "skim" in issue else None
            if cat:
                low_sev = "skim" in issue or issue.startswith("machine-sounding shape")
                r.add(cat, "low" if low_sev else "medium", "Wording", f"Bullet {x['n']}: {issue}.")
    brit = sorted({m.group(0) for m in BRITISH.finditer(all_text)} - {w for w in BRITISH_OK} - {w.title() for w in BRITISH_OK})
    # "merchandising", "advertised": the -ise verb is spelled that way everywhere
    brit = [w for w in brit if re.sub(r"(ing|d)$", "", w.lower()).rstrip("e") + "e" not in BRITISH_OK]
    brit = [w for w in brit if w.lower() not in BRITISH_OK and re.search(r"(isation|ising|ised|yse|ysing|our$|lled|lling)", w.lower())]
    if brit:
        r.add("style", "low", "Spelling variant",
              f"British spellings {brit}. US and Canadian postings mostly use -ize, UK and Australian ones -ise; "
              "match the market (07-markets/<cc>/market.md norms) and keep one throughout.")
    acr = Counter(a for a in re.findall(r"\b[A-Z]{2,6}s?\b", all_text) if a.rstrip("s") not in KNOWN_ACRONYMS and a not in KNOWN_ACRONYMS)
    unexpanded = [a for a in acr if not expanded(a, all_text)]
    if unexpanded:
        r.add("style", "low", "Acronyms",
              f"Acronyms never spelled out: {', '.join(sorted(unexpanded))}. Spell out the ones recruiters search for "
              "(e.g. 'request for quote (RFQ)'); domain ones can stay for a capital-markets reader.")
    if "~" in all_text:
        r.add("style", "info", "Approximations", f"'~' used {all_text.count('~')} times; fine in text, but see the math-font check.")

    # ---- sections
    secs = {s.lower() for s in doc["sections"]}
    for need in ("experience", "education", "skills"):
        if not any(need in s for s in secs):
            r.add("sections", "high", "Required sections", f"No '{need}' section.")
    if not doc.get("headline"):
        r.add("sections", "low", "Headline", "No headline under the name (title recruiters search by).")

    # ---- total experience (rule 7): parsers sum the dated roles; a skimming recruiter sees the latest one
    months, gaps = experience_months(doc["roles"], today)
    r.data["experience_months"] = months
    big = [(g, n) for g, n in gaps if n >= 12]
    top_lines = (doc.get("headline") or "") + " " + (doc.get("summary") or "")
    if big and doc["roles"] and not re.search(r"\b\d+\+?\s*(years|yrs)\b", top_lines, re.I):
        latest = month_span(doc["roles"][0]["dates"], today)
        r.add("sections", "medium", "Total experience",
              f"Roles add up to {months // 12} years {months % 12} months, with a {big[0][1]}-month gap ({big[0][0]}). "
              f"A recruiter skimming the latest role sees about {round((latest[1] - latest[0] + 1) / 12, 1) if latest else '?'} "
              f"years, and recency-weighted parsers discount the earlier role. State the total ('{months // 12} years') "
              "in the headline or a summary.")

    # ---- the top third (rule 2): headline, summary and the first three bullets of the current role
    first = doc["roles"][0]["groups"] if doc["roles"] else []
    top3 = [b for g in first for b in g["bullets"]][:3]
    top_text = "\n".join([top_lines] + top3)
    r.data["top_third"] = top3
    if top3 and not any(re.search(r"\d", "".join(metric_numbers(b))) for b in top3):
        r.add("impact", "medium", "Top third",
              "None of the first three bullets of the current role carries a number; recruiters read those, the "
              "headline and the dates in the first seconds. Lead with a quantified bullet.")

    # ---- opening line (rules 3 and 4): acronyms and old versions in the first thing a reader sees
    opening = "\n".join([top_lines] + top3[:1])
    market_vocab = {t.lower() for t in market_terms(3)[0]}
    open_acr = sorted({a for a in re.findall(r"\b[A-Z]{2,6}\b", opening)
                       if a not in KNOWN_ACRONYMS and a.lower() not in market_vocab and not expanded(a, all_text)})
    if open_acr:
        r.add("style", "medium", "Opening acronyms",
              f"Unexplained acronyms in the headline, summary or first bullet: {', '.join(open_acr)}. A recruiter or an "
              "AI/FDE hiring manager outside the domain stalls here; translate them or spell them out (rule R2).")
    anchors = sorted({m.group(0) for m in VERSION_ANCHOR.finditer(opening)})
    if anchors:
        r.add("style", "low", "Version in opening line",
              f"{', '.join(anchors)} in the opening line reads as an old stack to a reader screening for current "
              "versions. Name the version in Skills and keep the opening line unversioned ('Java / Spring').")

    # ---- keywords
    parts = {"headline": doc.get("headline") or "", "summary": doc.get("summary") or "",
             "skills": "\n".join(", ".join(v) for v in doc["skills"].values()), "bullets": [b for _, _, b in bullets]}
    resume_text = all_text
    if jd_text:
        jd_keywords(r, resume_text, jd_text, doc, parts, top_text)
    if use_market:
        market_keywords(r, resume_text, parts)
    return r


def end_after(text: str, today: date) -> bool:
    m = re.search(r"([A-Za-z]{3})[a-z]*['’ ]?\s*'?(\d{2,4})", text or "")
    if not m:
        return False
    months = "jan feb mar apr may jun jul aug sep oct nov dec".split()
    try:
        mon = months.index(m.group(1).lower()[:3]) + 1
    except ValueError:
        return False
    y = int(m.group(2))
    y = y + 2000 if y < 100 else y
    return (y, mon) >= (today.year, today.month)


def bullet_line_counts(pdf: dict, bullets: list[str]) -> list[tuple[int, str]] | None:
    """Lines each bullet takes in the PDF, and the text of its last line, found by
    walking the PDF's lines in order and consuming them until the bullet's text
    is covered."""
    lines = pdf.get("lines")
    if not lines:
        return None
    norm = lambda t: re.sub(r"[^a-z0-9]", "", t.lower())
    pl = [norm(t) for _, _, t in lines]
    out, j = [], 0
    for b in bullets:
        nb = norm(b)
        head = nb[:18]
        k = next((i for i in range(j, len(pl)) if head and head in pl[i] or (pl[i] and nb.startswith(pl[i][-18:]) and len(pl[i]) > 10)), None)
        if k is None:
            return None
        got, n = len(pl[k]) - max(0, pl[k].find(head)), 1
        i = k + 1
        while got < len(nb) * 0.97 and i < len(pl):
            got += len(pl[i])
            n += 1
            i += 1
        out.append((n, lines[i - 1][2]))
        j = i
    return out


SKILLS_ONLY_NOTE = ("Textkernel/Sovren date a skill by the job it appears under, so a term only in Skills gets no "
                    "months of use or last-used date, and keyword scorers weigh a term in Skills plus a bullet with a "
                    "number highest. Where the fact ledger supports it, use the term in a bullet; otherwise list it in "
                    "best-fit-plan.md as a zero-tenure risk. Never add it to a bullet without a fact behind it.")


def jd_keywords(r: Report, resume: str, jd: str, doc: dict, parts: dict | None = None, top_text: str = "") -> None:
    # Saved postings carry a header (URL, title, notes) before a "---" line;
    # only the posting text below it counts.
    jd = re.sub(r"https?://\S+", " ", posting_body(jd))
    terms = canonical_terms(vocabulary())
    lower = jd.lower()
    cut = max(lower.find("nice to have"), lower.find("preferred"), lower.find("bonus"), lower.find("asset"))
    req, nice = (jd[:cut], jd[cut:]) if cut > 0 else (jd, "")
    rows, wt, got = [], 0.0, 0.0
    for canon, spell in terms.items():
        in_req, in_nice = find_term(req, spell), find_term(nice, spell)
        if not (in_req or in_nice):
            continue
        weight = 2.0 if in_req else 1.0
        have = find_term(resume, spell)
        exact = have and have.lower() == (in_req or in_nice).lower()
        wt += weight
        got += weight if have else 0
        rows.append({"term": canon, "jd_form": in_req or in_nice, "required": bool(in_req),
                     "resume_form": have, "exact": bool(exact),
                     "placement": placement(parts, spell) if parts and have else [],
                     "top_third": bool(have and top_text and find_term(top_text, spell))})
    rate = got / wt if wt else None
    r.data["jd"] = {"match_rate": rate, "terms": sorted(rows, key=lambda x: (not x["required"], x["resume_form"] is not None, x["term"]))}
    if rate is not None:
        missing_req = [x["term"] for x in rows if x["required"] and not x["resume_form"]]
        sev = "high" if rate < 0.6 else "medium" if rate < 0.75 else "info"
        r.add("keywords", sev, "Posting match",
              f"Hard-skill match {round(100 * rate)}% (required terms weigh double; Jobscan's target is 75%). "
              + (f"Missing required: {', '.join(missing_req)}." if missing_req else ""))
        inexact = [f"{x['term']} (posting: '{x['jd_form']}', resume: '{x['resume_form']}')" for x in rows if x["resume_form"] and not x["exact"]]
        if inexact:
            r.add("keywords", "low", "Exact wording", "Same skill, different form; ATS searches match exact forms: " + "; ".join(inexact))
        present_req = [x for x in rows if x["required"] and x["resume_form"]]
        skills_only = [x["term"] for x in present_req if x["placement"] and not any(p.startswith("bullet") for p in x["placement"])]
        if skills_only:
            r.add("keywords", "medium" if len(skills_only) >= 3 else "low", "Keyword placement",
                  f"Required terms only in Skills/headline, in no bullet: {', '.join(skills_only)}. " + SKILLS_ONLY_NOTE)
        low_down = [x["term"] for x in present_req if not x["top_third"]]
        if top_text and present_req and len(low_down) > len(present_req) / 2:
            r.add("keywords", "low", "Top third",
                  f"{len(low_down)} of {len(present_req)} required terms the resume has sit below the headline, summary "
                  f"and first three bullets: {', '.join(low_down[:8])}. Recruiters skim the top third first; move the "
                  "bullets that carry them up where the order is a choice.")
    title = next((l.strip() for l in jd.splitlines() if l.strip()), "")
    if title and doc.get("headline") and not any(w.lower() in doc["headline"].lower() for w in re.findall(r"[A-Za-z]{4,}", title)[:3]):
        r.add("keywords", "low", "Job title", f"Headline doesn't echo the posting title '{title[:80]}' "
              "(framework/resume-rules.md: a headline under the name that echoes the title).")


def market_keywords(r: Report, resume: str, parts: dict | None = None) -> None:
    counts, total = market_terms(3)
    if not total:
        return
    terms = canonical_terms(list(counts))
    rows = []
    for canon, n in counts.most_common(40):
        spell = terms.get(canon, [canon])
        have = find_term(resume, spell)
        rows.append({"term": canon, "postings": n, "share": n / total, "resume_form": have,
                     "placement": placement(parts, spell) if parts and have else []})
    skills_only = [f"{x['term']} ({round(100 * x['share'])}%)" for x in rows[:25]
                   if x["placement"] and not any(p.startswith("bullet") for p in x["placement"])]
    if skills_only:
        r.add("keywords", "info", "Keyword placement",
              f"Top-25 market terms only in Skills, in no bullet: {', '.join(skills_only)}. " + SKILLS_ONLY_NOTE)
    r.data["market"] = {"postings": total, "terms": rows}
    top = rows[:25]
    covered = [x for x in top if x["resume_form"]]
    r.data["market"]["top25_covered"] = len(covered)
    missing = [f"{x['term']} ({round(100 * x['share'])}%)" for x in top if not x["resume_form"]]
    r.add("keywords", "info" if len(covered) >= 15 else "medium", "Market keywords",
          f"{len(covered)} of the 25 technologies most asked for in {total} saved postings appear. Missing: "
          f"{', '.join(missing)}. These are gaps to close with real work (record them in the application's "
          "best-fit-plan.md), not words to add.")


# ---------------------------------------------------------------- output

def scores(r: Report) -> dict:
    out = {}
    for cat in WEIGHTS:
        cost = sum(SEV_COST[f["severity"]] for f in r.findings if f["category"] == cat)
        out[cat] = round(max(0.0, 10.0 - cost), 1)
    out["overall"] = round(sum(out[c] * w for c, w in WEIGHTS.items()) * 10)
    return out


def render(r: Report, doc: dict, pdf: dict, paths: dict) -> str:
    s = scores(r)
    L = [f"# Resume check: {paths['tex'].relative_to(ROOT) if paths['tex'].is_relative_to(ROOT) else paths['tex']}",
         "", f"Checked {date.today().isoformat()} by `tools/resume_check.py`. Scores are this tool's own (out of 10 per "
         "category), modelled on what Resume Worded, Jobscan and parser tests reward; they are not those services' numbers.", "",
         f"**Overall {s['overall']}/100** · " + " · ".join(f"{k} {s[k]}" for k in WEIGHTS), "",
         f"Pages {pdf['pages']} · words {r.data.get('total_words')} · bullets {len(r.data.get('bullets', []))} · "
         f"quantified {round(100 * r.data.get('quantified_share', 0))}% · extractors {', '.join(pdf['extractors']) or 'none'}", ""]
    order = {"high": 0, "medium": 1, "low": 2, "info": 3}
    for cat in WEIGHTS:
        fs = sorted((f for f in r.findings if f["category"] == cat), key=lambda f: order[f["severity"]])
        if not fs:
            continue
        L += [f"## {cat.upper()} ({s[cat]}/10)", ""]
        L += [f"- **{f['severity']}** · {f['check']}: {f['message']}" for f in fs]
        L.append("")
    L += ["## Bullets", "", "| # | Role / group | Words | Lines | Numbers | Result stated | Opener | Issues |",
          "| --- | --- | --- | --- | --- | --- | --- | --- |"]
    for x in r.data.get("bullets", []):
        L.append(f"| {x['n']} | {x['role']}{' / ' + x['group'] if x['group'] else ''} | {x['words']} | {x['lines']} | "
                 f"{x['metrics']} | {'yes' if x['outcome'] else '**no**'} | {x['first']} | {'; '.join(x['issues'])} |")
    if r.data.get("jd"):
        j = r.data["jd"]
        L += ["", f"## Posting keywords ({round(100 * j['match_rate']) if j['match_rate'] is not None else '-'}% match)", "",
              "| Term | In posting as | Required | In resume as | Where | Top third |", "| --- | --- | --- | --- | --- | --- |"]
        L += [f"| {t['term']} | {t['jd_form']} | {'yes' if t['required'] else 'nice'} | {t['resume_form'] or '**missing**'} | "
              f"{', '.join(t['placement']) or '-'} | {'yes' if t['top_third'] else '-'} |" for t in j["terms"]]
    if r.data.get("market"):
        m = r.data["market"]
        L += ["", f"## Market keywords ({m['postings']} saved postings)", "", "| Term | Postings | Share | In resume as | Where |",
              "| --- | --- | --- | --- | --- |"]
        L += [f"| {t['term']} | {t['postings']} | {round(100 * t['share'])}% | {t['resume_form'] or '—'} | "
              f"{', '.join(t['placement']) or '—'} |" for t in m["terms"]]
    L += ["", "## How a parser reads the PDF", ""]
    for name, text in pdf["extractors"].items():
        head = " / ".join(x.strip() for x in text.splitlines() if x.strip())[:400]
        L.append(f"- **{name}**: {head} …")
    L += ["", "What this cannot check, and why: `framework/resume-checker.md`.", ""]
    return "\n".join(L)


# ---------------------------------------------------------------- calibration

# Outside scores, one row per (version, service, metric). This tool's own
# scores are logged beside them, so the two can be compared over versions.
SCORES = APPS / "resume-scores.csv"
SCORE_FIELDS = ["date", "version", "service", "metric", "value", "note"]
# Names the services use for a check -> this tool's check. A service check not
# listed here is one we don't model yet.
SERVICE_CHECKS = {
    "quantify impact": "Quantified impact", "quantification": "Quantified impact",
    "repetition": "Repeated action verbs", "overused words": "Repeated action verbs",
    "weak verbs": "Weak action verbs", "action verbs": "Weak action verbs",
    "accomplishments": "Accomplishment vs duty", "accomplishment-oriented language": "Accomplishment vs duty",
    "responsibilities": "Accomplishment vs duty",
    "leadership": "Growth and soft-skill signals", "teamwork": "Growth and soft-skill signals",
    "drive": "Growth and soft-skill signals", "growth signals": "Growth and soft-skill signals",
    "analytical": "Growth and soft-skill signals", "communication": "Growth and soft-skill signals",
    "length": "Total length", "page density": "Total length", "total bullet points": "Total bullets",
    "bullet lengths": "Bullet length", "use of bullets": "Bullets per role",
    "filler words": "Filler words", "buzzwords": "Buzzwords", "personal pronouns": "Pronouns",
    "active voice": "Passive voice", "consistency": "Dates", "dates": "Dates",
    "spelling": "Spelling variant", "spelling & consistency": "Spelling variant",
    "unnecessary sections": "Unnecessary section", "sections": "Required sections",
    "contact and personal details": "Contact details", "contact details": "Contact details",
    "ats parse rate": "Text layer", "parse rate": "Text layer", "file format": "Text layer",
    "hard skills": "Posting match", "soft skills": "Growth and soft-skill signals", "job title": "Job title",
    "searchability": "Contact details", "formatting": "Layout", "education match": "Required sections",
}


def read_scores() -> list[dict]:
    import csv
    if not SCORES.is_file():
        return []
    with SCORES.open(encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def record_scores(label: str, ours: dict, service: str, score: str, checks: str | None, note: str | None) -> None:
    import csv
    rows = read_scores()
    today = date.today().isoformat()
    new = []
    if not any(r["version"] == label and r["service"] == "resume_check" for r in rows):
        new += [{"date": today, "version": label, "service": "resume_check", "metric": k, "value": v, "note": ""}
                for k, v in ours.items()]
    new.append({"date": today, "version": label, "service": service, "metric": "overall", "value": score, "note": note or ""})
    for part in filter(None, (checks or "").split(";")):
        name, _, val = part.partition("=")
        new.append({"date": today, "version": label, "service": service, "metric": name.strip(),
                    "value": val.strip(), "note": ""})
    first = not SCORES.is_file()
    with SCORES.open("a", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=SCORE_FIELDS)
        if first:
            w.writeheader()
        w.writerows(new)


def calibrate() -> str:
    rows = read_scores()
    if not rows:
        return f"No outside scores yet. Record one with --record \"Resume Worded\" 68 (file: {SCORES.relative_to(ROOT)})."
    ours = {r["version"]: float(r["value"]) for r in rows if r["service"] == "resume_check" and r["metric"] == "overall"}
    services = sorted({r["service"] for r in rows if r["service"] != "resume_check"})
    L = ["# Calibration: this tool's score against the services'", ""]
    for svc in services:
        pts = [(v, ours[v], float(r["value"])) for r in rows for v in [r["version"]]
               if r["service"] == svc and r["metric"] == "overall" and v in ours and re.fullmatch(r"[\d.]+", r["value"])]
        L += [f"## {svc} ({len(pts)} versions)", "", "| Version | Ours | Theirs | Difference |", "| --- | --- | --- | --- |"]
        L += [f"| `{v}` | {o:.0f} | {t:.0f} | {t - o:+.0f} |" for v, o, t in pts]
        if len(pts) >= 3:
            mo, mt = sum(p[1] for p in pts) / len(pts), sum(p[2] for p in pts) / len(pts)
            sxx = sum((p[1] - mo) ** 2 for p in pts)
            b = sum((p[1] - mo) * (p[2] - mt) for p in pts) / sxx if sxx else 0.0
            same = sum(1 for p, q in zip(pts, pts[1:]) if (q[1] - p[1]) * (q[2] - p[2]) > 0)
            L += ["", f"Fit: theirs ≈ {mt - b * mo:.1f} + {b:.2f} × ours. Between consecutive versions both scores "
                  f"moved the same way {same} of {len(pts) - 1} times. Below 5 versions this is a hint, not a fit."]
        elif pts:
            L += ["", f"Mean difference {sum(p[2] - p[1] for p in pts) / len(pts):+.1f}. Three or more versions give a fit."]
        checks = [r for r in rows if r["service"] == svc and r["metric"] != "overall"]
        if checks:
            L += ["", "| Their check | Their result | Versions | Our check |", "| --- | --- | --- | --- |"]
            seen = {}
            for r in checks:
                seen.setdefault(r["metric"], []).append((r["version"], r["value"]))
            for name, vals in seen.items():
                ours_name = SERVICE_CHECKS.get(name.lower())
                L.append(f"| {name} | {vals[-1][1]} | {len(vals)} | {ours_name or '**not modelled: candidate new check**'} |")
        L.append("")
    return "\n".join(L)


def main() -> int:
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")
        except AttributeError:
            pass
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("app", nargs="?", help="<company>_<role> under 03-applications (default: master resume)")
    ap.add_argument("--track", help="a track base, 02-resume/tracks/<name>/ (tools/make_track.py)")
    ap.add_argument("--tex")
    ap.add_argument("--pdf")
    ap.add_argument("--jd", help="posting text file to match against")
    ap.add_argument("--no-market", action="store_true", help="skip the saved-postings keyword table")
    ap.add_argument("--terms", help="extra keyword vocabulary, one term per line")
    ap.add_argument("--pages", type=int, default=1, help="the page goal (default 1)")
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--out", help="write the report here")
    ap.add_argument("--record", nargs=2, metavar=("SERVICE", "SCORE"),
                    help="log an outside score for this PDF's version (with ours) in 03-applications/resume-scores.csv")
    ap.add_argument("--checks", help='with --record: the service\'s checks, "Quantify impact=fail;Repetition=4/10"')
    ap.add_argument("--note", help="with --record: free text, e.g. which upload or posting")
    ap.add_argument("--calibrate", action="store_true", help="compare logged outside scores with ours")
    a = ap.parse_args()
    if a.calibrate:
        print(calibrate())
        return 0
    base = APPS / a.app if a.app else MASTER / "tracks" / a.track if a.track else MASTER
    tex = Path(a.tex) if a.tex else base / "resume.tex"
    pdf = Path(a.pdf) if a.pdf else base / PDF_NAME
    if a.terms:
        EXTRA_TERMS.extend(t.strip() for t in Path(a.terms).read_text(encoding="utf-8").splitlines() if t.strip())
    posting = next((base / n for n in ("posting.md", "jd.txt") if a.app and (base / n).is_file()), None)
    jd = Path(a.jd) if a.jd else posting
    if not tex.is_file():
        sys.exit(f"not found: {tex}")
    doc = parse_tex(tex)
    info = pdf_info(pdf) if pdf.is_file() else {"extractors": {}, "pages": None, "math_glyphs": [], "columns": False, "images": 0}
    if not pdf.is_file():
        print(f"warning: {pdf} not found; build it first (tools/build_resume.py). Parse checks skipped.", file=sys.stderr)
    jd_text = jd.read_text(encoding="utf-8", errors="replace") if jd else None
    r = check(doc, info, jd_text, not a.no_market, date.today(), a.pages)
    if a.record:
        if not pdf.is_file():
            sys.exit("--record needs the built PDF: the version label comes from its text")
        label = version_label(pdf_text(pdf))
        record_scores(label, scores(r), a.record[0], a.record[1], a.checks, a.note)
        print(f"recorded {a.record[0]} {a.record[1]} for version {label} (ours {scores(r)['overall']}) "
              f"in {SCORES.relative_to(ROOT)}", file=sys.stderr)
    if a.json:
        out = json.dumps({"scores": scores(r), "findings": r.findings, "data": r.data}, indent=1, ensure_ascii=False)
    else:
        out = render(r, doc, info, {"tex": tex, "pdf": pdf})
    if a.out:
        Path(a.out).write_text(out, encoding="utf-8")
        print(f"wrote {a.out}  (overall {scores(r)['overall']}/100)")
    else:
        print(out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
