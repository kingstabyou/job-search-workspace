"""Tests for tools/resume_check.py and tools/build_resume.py on the fictional sample template."""
import json
import shutil
import subprocess
import sys
import unittest
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory

REPO = Path(__file__).resolve().parent.parent
SAMPLE = REPO / "templates" / "resume" / "deedy" / "resume.tex"
sys.path.insert(0, str(REPO / "tools"))
import build_resume  # noqa: E402
import resume_check as rc  # noqa: E402

NO_PDF = {"extractors": {}, "pages": None, "math_glyphs": [], "columns": False, "images": 0}
POSTING = """URL: https://example.com/jobs/1
Title: Backend Engineer
---
Backend Engineer

We build payment APIs. You will design REST APIs in Java and Spring Boot, run services on Kubernetes,
and stream events with Kafka. Tests in JUnit. PostgreSQL experience is required. """ + "Details. " * 30 + """

Nice to have: Terraform and Datadog.
"""


class ParseSample(unittest.TestCase):
    def test_sample_parses_into_roles_skills_and_header(self):
        doc = rc.parse_tex(SAMPLE)
        self.assertEqual(doc["name"], "Alex Example")
        self.assertEqual(doc["headline"], "Backend Software Engineer | Java, Spring Boot, REST APIs")
        self.assertTrue(doc["contact"].startswith("Example City | "))
        self.assertEqual([r["company"] for r in doc["roles"]], ["Northwind Logistics", "Contoso Retail"])
        self.assertEqual(doc["roles"][0]["groups"][0]["heading"], "Shipment Tracking Platform (~ 2 million parcels a month)")
        self.assertIn("Languages", doc["skills"])
        self.assertEqual(doc["sections"], ["Work Experience", "Skills", "Education"])

    def test_detex_keeps_separators_and_drops_spacing_commands(self):
        self.assertEqual(rc.detex(r"\small A \textbar{} B \vspace{1pt} \abt 5"), "A | B ~ 5")


class Checks(unittest.TestCase):
    def setUp(self):
        self.doc = rc.parse_tex(SAMPLE)

    def findings(self, jd=None):
        return rc.check(self.doc, NO_PDF, jd, False, date(2026, 10, 29))

    def test_posting_match_reports_required_gaps_without_touching_the_resume(self):
        r = self.findings(POSTING)
        missing = [t["term"] for t in r.data["jd"]["terms"] if t["required"] and not t["resume_form"]]
        self.assertEqual(sorted(missing), ["Kafka", "Kubernetes"])
        nice = {t["term"]: t["required"] for t in r.data["jd"]["terms"]}
        self.assertFalse(nice["Terraform"])
        self.assertTrue(any(f["check"] == "Posting match" for f in r.findings))

    def test_sample_has_no_style_findings(self):
        r = self.findings()
        self.assertEqual([f for f in r.findings if f["category"] == "style"], [])

    def test_present_and_a_year_are_one_date_style(self):
        r = self.findings()
        self.assertFalse(any(f["check"] == "Dates" for f in r.findings))

    def test_ise_verbs_are_not_british_spellings(self):
        self.doc["roles"][1]["groups"][0]["bullets"].append("Advertised and merchandising work; optimised a query.")
        msgs = [f["message"] for f in self.findings().findings if f["check"] == "Spelling variant"]
        self.assertEqual(len(msgs), 1)
        self.assertIn("optimised", msgs[0])
        self.assertNotIn("merchandising", msgs[0])

    def test_near_empty_last_line_and_page_goal(self):
        bullets = [b for role in self.doc["roles"] for g in role["groups"] for b in g["bullets"]]
        lines = []
        for i, b in enumerate(bullets):
            lines.append((0, (0, 0, 0, 0), b[: len(b) - 9] if i == 1 else b))
            if i == 1:
                lines.append((0, (0, 0, 0, 0), b[len(b) - 9:]))  # bullet 2 wraps its last word or two
        pdf = dict(NO_PDF, lines=lines, pages=2)
        r = rc.check(self.doc, pdf, None, False, date(2026, 10, 29))
        runt = [f for f in r.findings if f["check"] == "Near-empty last line"]
        self.assertEqual(len(runt), 1)
        self.assertIn("[2]", runt[0]["message"])
        self.assertTrue(any(f["check"] == "Page count" for f in r.findings))
        r2 = rc.check(self.doc, pdf, None, False, date(2026, 10, 29), max_pages=2)
        self.assertFalse(any(f["check"] == "Page count" for f in r2.findings))

    def test_unicode_date_dash_is_flagged(self):
        self.assertFalse(any(f["check"] == "Date dashes" for f in self.findings().findings))
        self.doc["roles"][0]["dates"] = "Jan 2022 – Present"
        self.assertTrue(any(f["check"] == "Date dashes" for f in self.findings().findings))

    def test_skills_md_names_join_the_vocabulary(self):
        with TemporaryDirectory() as tmp:
            skills = Path(tmp) / "skills.md"
            skills.write_text("| Skill | Category | Level |\n| --- | --- | --- |\n| Temporal | tool | project |\n", encoding="utf-8")
            old = rc.SKILLS
            rc.SKILLS = skills
            try:
                self.assertIn("Temporal", rc.vocabulary())
                self.assertNotIn("Skill", rc.vocabulary())
            finally:
                rc.SKILLS = old


class Cli(unittest.TestCase):
    def test_json_output_on_a_tex_without_pdf(self):
        with TemporaryDirectory() as tmp:
            tex = Path(tmp) / "resume.tex"
            shutil.copy(SAMPLE, tex)
            jd = Path(tmp) / "posting.md"
            jd.write_text(POSTING, encoding="utf-8")
            proc = subprocess.run([sys.executable, str(REPO / "tools" / "resume_check.py"), "--tex", str(tex),
                                   "--pdf", str(Path(tmp) / "none.pdf"), "--jd", str(jd), "--no-market", "--json"],
                                  capture_output=True, text=True, encoding="utf-8")
            self.assertEqual(proc.returncode, 0, proc.stderr)
            out = json.loads(proc.stdout)
            self.assertIn("overall", out["scores"])
            self.assertIn("build it first", proc.stderr)


@unittest.skipUnless(build_resume.find_engine("xelatex"), "XeLaTeX not installed")
class Build(unittest.TestCase):
    def test_sample_builds_to_one_page(self):
        with TemporaryDirectory() as tmp:
            tex = Path(tmp) / "sample" / "resume.tex"
            tex.parent.mkdir()
            shutil.copy(SAMPLE, tex)
            proc = subprocess.run([sys.executable, str(REPO / "tools" / "build_resume.py"), "--tex", str(tex),
                                   "--as", "Alex_Example_Resume.pdf"], capture_output=True, text=True, encoding="utf-8")
            self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)
            self.assertIn("Pages: 1\n", proc.stdout)
            self.assertTrue((tex.parent / "resume.pdf").is_file())
            self.assertTrue((tex.parent / "Alex_Example_Resume.pdf").is_file())
            shutil.rmtree(REPO / "build" / "sample", ignore_errors=True)


@unittest.skipUnless(build_resume.find_engine("lualatex"), "LuaLaTeX not installed")
class BuildEuropass(unittest.TestCase):
    def test_europass_sample_builds_within_two_pages_beside_its_source(self):
        with TemporaryDirectory() as tmp:
            tex = Path(tmp) / "eusample" / "resume-europass.tex"
            tex.parent.mkdir()
            shutil.copy(REPO / "templates" / "resume" / "europass" / "resume.tex", tex)
            proc = subprocess.run([sys.executable, str(REPO / "tools" / "build_resume.py"), "--tex", str(tex), "--template", "europass"],
                                  capture_output=True, text=True, encoding="utf-8")
            self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)
            self.assertRegex(proc.stdout, r"Pages: [12]\n")
            self.assertTrue((tex.parent / "resume-europass.pdf").is_file())
            self.assertFalse((tex.parent / "resume.pdf").exists())
            shutil.rmtree(REPO / "build" / "eusample_europass", ignore_errors=True)


if __name__ == "__main__":
    unittest.main()
