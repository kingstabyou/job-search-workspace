"""Tests for tools/screen_sim.py - which harvested postings count, the recruiter search, and the grade rule."""
import contextlib
import io
import json
import sys
import unittest
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory

REPO = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO / "tools"))
import screen_sim as ss  # noqa: E402

RESUME = """Alex Example | alex.example@example.com
Work Experience
Northwind Logistics | Software Engineer | Jan 2022 - Present
Built REST APIs in Java and Spring Boot; moved order events onto Apache Kafka.
Contoso Retail | Junior Developer | Jun 2019 - Dec 2021
Education
Example University | BSc Computer Science | 2015 - 2019
"""


def details(n, title="Backend Engineer", must=("Java", "Kafka", "Kubernetes"), years=None, label="silent", employment="permanent"):
    return {"is_posting": True, "matches_listing": True, "key": f"k{n}", "title": title, "company": f"Example {n}",
            "must_have": list(must), "nice_to_have": ["Docker"], "work_auth": {"label": label, "quotes": []},
            "employment": {"value": employment}, "seniority": {"level": "intermediate", "years_min": years}}


class ScreenSim(unittest.TestCase):
    def setUp(self):
        self._tmp = TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.harvest = Path(self._tmp.name)
        self._old = ss.HARVEST
        ss.HARVEST = self.harvest
        self.addCleanup(setattr, ss, "HARVEST", self._old)
        for i, d in enumerate([details(1), details(2, label="excludes-permit-holders"), details(3, employment="contract"),
                               details(4, title="Sales Manager"), details(5, title="Java Developer", years=8)]):
            (self.harvest / f"k{i + 1}.json").write_text(json.dumps(d), encoding="utf-8")

    def test_selection_respects_gates_and_families(self):
        keys = {d["key"] for d in ss.load_postings(list(ss.FAMILIES))}
        self.assertEqual(keys, {"k1", "k5"})
        ss.SETTINGS["skip_excluded"] = False
        self.addCleanup(ss.SETTINGS.__setitem__, "skip_excluded", True)
        self.assertIn("k2", {d["key"] for d in ss.load_postings(list(ss.FAMILIES))})

    def test_search_needs_the_exact_terms_and_years(self):
        terms = ss.canonical_terms(["Java", "Kafka", "Kubernetes", "Docker"])
        years, _ = ss.parser_years(RESUME, date(2026, 10, 29))
        self.assertEqual(years, 6.0)  # whole years per span (2+4); education dates are not experience
        by_key = {d["key"]: d for d in ss.load_postings(list(ss.FAMILIES))}
        r = ss.search_one(by_key["k1"], RESUME, terms, years)
        self.assertEqual([x["exact"] for x in r["required"]], [True, True, False])
        self.assertTrue(r["top3_found"] is False and r["family_title"])
        self.assertFalse(ss.search_one(by_key["k5"], RESUME, terms, years)["years_filter"])

    def test_details_folder_counts_every_valid_posting(self):
        """--details: one application's posting counts whatever its title or gates; malformed files are skipped."""
        full = dict(details(9, title="Sales Manager", label="excludes-permit-holders", employment="contract"),
                    summary="", tech_stack=[], responsibilities=[], languages=[], contacts=[], work_mode="hybrid")
        (self.harvest / "k9.json").write_text(json.dumps(full), encoding="utf-8")
        ss.SETTINGS["chosen"] = True
        self.addCleanup(ss.SETTINGS.__setitem__, "chosen", False)
        with contextlib.redirect_stderr(io.StringIO()) as err:
            got = ss.load_postings(list(ss.FAMILIES))
        self.assertIn("skipped k1.json", err.getvalue())
        self.assertEqual([d["key"] for d in got], ["k9"])  # k1-k5 lack the summary and list fields
        self.assertIn(got[0]["family"], ss.FAMILIES)

    def test_grade_rule(self):
        q = lambda kind, v: {"id": "x", "kind": kind, "verdict": v}
        self.assertEqual(ss.grade_of([q("basic", "met"), q("preferred", "met")])["grade"], "A")
        self.assertEqual(ss.grade_of([q("basic", "met"), q("preferred", "unmet")])["grade"], "B")
        self.assertEqual(ss.grade_of([q("basic", "met"), q("basic", "partial"), q("basic", "met")])["grade"], "C")
        self.assertEqual(ss.grade_of([q("basic", "unmet"), q("basic", "partial")])["grade"], "D")


if __name__ == "__main__":
    unittest.main()
