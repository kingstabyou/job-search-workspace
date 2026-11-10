"""Tests for the workspace tools ported in the November update: wording check, experience months, track bases,
the pipeline, the evidence scan, the approach graph, the question feed, the system design coach and lesson decks.
They run against the fictional examples in templates/ and the shipped study/ material, never personal data."""
import shutil
import subprocess
import sys
import tempfile
import tomllib
import unittest
from datetime import date
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO / "tools"))

import approach_graph as ag  # noqa: E402
import evidence_scan as es  # noqa: E402
import make_track as mt  # noqa: E402
import pipeline as pl  # noqa: E402
import question_feed as qf  # noqa: E402
import resume_check as rc  # noqa: E402
import wording_check as wc  # noqa: E402

T = REPO / "templates"


class WordingCheck(unittest.TestCase):
    def test_tells_and_shapes(self):
        self.assertIn("delve", wc.tells("I will delve into the logs."))
        self.assertEqual(wc.tells("Cut build time from 25 to 9 minutes."), [])
        self.assertTrue(wc.constructions("It is not just a cache, it is a contract."))

    def test_ing_tail_and_glyphs(self):
        self.assertTrue(wc.ing_tail("Rebuilt the loader, cutting load time by half."))
        self.assertFalse(wc.ing_tail("Rebuilt the loader; load time fell by half."))
        self.assertTrue(wc.glyph_issues("eﬃcient → faster"))
        self.assertEqual(wc.glyph_issues("plain text"), [])


class ExperienceMonths(unittest.TestCase):
    def test_overlap_counted_once_and_gap_reported(self):
        roles = [{"dates": "Jan 2020 - Dec 2020"}, {"dates": "Jun 2020 - Mar 2021"}, {"dates": "Jan 2022 - Present"}]
        total, gaps = rc.experience_months(roles, date(2022, 12, 1))
        self.assertEqual(total, 27)
        self.assertEqual(gaps, [("Mar 2021 to Jan 2022", 9)])

    def test_year_only_dates(self):
        self.assertEqual(rc.month_span("2019 - 2020", date(2026, 1, 1)), (2019 * 12 + 1, 2020 * 12 + 12))
        self.assertIsNone(rc.month_span("sometime", date(2026, 1, 1)))


class Tracks(unittest.TestCase):
    def setUp(self):
        self.cfg = tomllib.loads((T / "tracks.example.toml").read_text(encoding="utf-8"))
        self.src = (T / "resume" / "deedy" / "resume.tex").read_text(encoding="utf-8")

    def test_pick(self):
        self.assertEqual(mt.pick("Senior AI Engineer", None, self.cfg), "ai")
        self.assertEqual(mt.pick("Java Developer", "Example City", self.cfg), "backend")
        self.assertEqual(mt.pick("Java Developer", "Somewhere Else", self.cfg), "abroad")

    def test_generate_ai_track(self):
        out = mt.generate_text(self.src, "ai", mt.tracks_of(self.cfg)["ai"])
        self.assertIn("AI Software Engineer", out)
        self.assertIn("section{Summary}", out)
        self.assertLess(out.index("singleItem{AI Tooling"), out.index("singleItem{Languages"))
        self.assertTrue(out.startswith("% GENERATED"))

    def test_generate_abroad_location(self):
        out = mt.generate_text(self.src, "abroad", mt.tracks_of(self.cfg)["abroad"])
        self.assertIn("resumeHeading{Northwind Logistics}{Software Engineer}{Head Office City}", out)


class Pipeline(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.tmp)
        self.saved = {k: getattr(pl, k) for k in ("APPS", "INVENTORY", "FACT_LEDGER", "TRACKER", "REVIEW_LEDGER")}
        self.addCleanup(lambda: [setattr(pl, k, v) for k, v in self.saved.items()])
        pl.APPS = self.tmp
        pl.INVENTORY = self.tmp / "none.toml"
        pl.REVIEW_LEDGER = self.tmp / "resume-review-ledger.md"
        self.app = self.tmp / "acme_dev"
        self.app.mkdir()
        (self.app / "posting.md").write_text("# Developer at Acme\n\nMust have: Java.\n", encoding="utf-8")

    def test_fresh_folder(self):
        steps = {s["id"]: s for s in pl.app_steps("acme_dev")}
        self.assertEqual(steps["posting"]["state"], pl.DONE)
        self.assertEqual(steps["fit"]["state"], pl.MISSING)
        self.assertNotIn("scan", steps)   # no evidence inventory yet
        self.assertTrue(pl.left(list(steps.values())))

    def test_waiver(self):
        (self.app / "flow-waivers.md").write_text("- screen-grade: no graders this time (candidate, 2026-11-10)\n", encoding="utf-8")
        self.assertIn("screen-grade", pl.waivers(self.app))


class EvidenceScan(unittest.TestCase):
    def setUp(self):
        self.ev = es.Evidence(T / "evidence-inventory.example.toml", T / "tech-bridges.example.toml")

    def test_tiers(self):
        md, data = es.scan_report(self.ev, "Backend dev", "Must have: Java, Kafka, MongoDB and PostgreSQL.", "", set())
        self.assertIn("Same shape, different tech", md)
        self.assertIn("**Kafka:**", md)
        self.assertIn("**MongoDB:**", md)

    def test_ledger_statuses(self):
        text = "### F-001 · X\n- **Status:** confirmed\n\n### F-002 · Y\n- **Status:** open\n"
        self.assertEqual(es.ledger_statuses(text), {"F-001": "confirmed", "F-002": "open"})


class ApproachGraph(unittest.TestCase):
    def test_example_graph_is_consistent(self):
        saved = (ag.GRAPH, ag.INVENTORY, ag.LEDGER)
        self.addCleanup(lambda: setattr(ag, "GRAPH", saved[0]) or setattr(ag, "INVENTORY", saved[1]) or setattr(ag, "LEDGER", saved[2]))
        tmp = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, tmp)
        ledger = tmp / "fact-ledger.md"
        ledger.write_text("### F-002 · Idempotent upserts\n- **Status:** confirmed\n", encoding="utf-8")
        ag.GRAPH, ag.INVENTORY, ag.LEDGER = T / "approach-graph.example.toml", T / "evidence-inventory.example.toml", ledger
        nodes, edges, sources, inv = ag.load()
        self.assertEqual(ag.problems(nodes, edges, sources, inv), [])
        self.assertIn("mermaid", "\n".join(ag.section("NW-TRACKING", nodes, edges, sources)))

    def test_missing_ref_flagged(self):
        saved = (ag.GRAPH, ag.INVENTORY, ag.LEDGER)
        self.addCleanup(lambda: setattr(ag, "GRAPH", saved[0]) or setattr(ag, "INVENTORY", saved[1]) or setattr(ag, "LEDGER", saved[2]))
        ag.GRAPH, ag.INVENTORY, ag.LEDGER = T / "approach-graph.example.toml", T / "evidence-inventory.example.toml", Path("no-such-ledger.md")
        nodes, edges, sources, inv = ag.load()
        self.assertTrue(any("F-002" in p for p in ag.problems(nodes, edges, sources, inv)))


class QuestionFeed(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.tmp)
        names = ("QUESTIONS", "RATINGS", "REPORT", "INVENTORY", "GAPS")
        saved = {k: getattr(qf, k) for k in names}
        self.addCleanup(lambda: [setattr(qf, k, v) for k, v in saved.items()])
        qf.QUESTIONS = T / "interview-questions.example.toml"
        qf.RATINGS = self.tmp / "ratings.toml"
        qf.REPORT = self.tmp / "feed.md"
        qf.INVENTORY = self.tmp / "none.toml"
        qf.GAPS = self.tmp / "gaps.csv"

    def test_shipped_taxonomy_and_example_check(self):
        class A:
            pass
        self.assertEqual(qf.cmd_check(A), 0)
        f = qf.Feed()
        self.assertEqual(len(f.topics), 185)
        for t in f.topics.values():   # the shipped taxonomy carries no personal links
            self.assertFalse({"ev", "core", "g"} & set(t))

    def test_ranking_and_rating(self):
        f = qf.Feed()
        ranked = [r["id"] for r in f.ranked()]
        self.assertIn("conc-race", ranked)
        before = next(r["priority"] for r in f.ranked() if r["id"] == "conc-race")

        class A:
            topic, level, note = "conc-race", 3, ["drilled"]
        self.assertEqual(qf.cmd_rate(A), 0)
        after = next(r["priority"] for r in qf.Feed().ranked() if r["id"] == "conc-race")
        self.assertLess(after, before)

    def test_classify(self):
        self.assertEqual(qf.suggest(qf.Feed(), "How does a HashMap resize?")[0][0], "java-hashmap")


class SystemDesignAndLessons(unittest.TestCase):
    def run_tool(self, *args):
        return subprocess.run([sys.executable, *args], cwd=REPO, capture_output=True, text=True, encoding="utf-8")

    def test_sysdesign_check(self):
        r = self.run_tool("tools/sysdesign.py", "check")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn("109 cards, 11 cases", r.stdout)

    def test_shipped_study_has_no_personal_links(self):
        cards = tomllib.loads((REPO / "study" / "system-design" / "cards.toml").read_text(encoding="utf-8"))["card"]
        cases = tomllib.loads((REPO / "study" / "system-design" / "cases.toml").read_text(encoding="utf-8"))["case"]
        self.assertFalse(any("ev" in c for c in cards))
        self.assertFalse(any("mine" in c for c in cases))

    @unittest.skipUnless(shutil.which("node"), "Node.js not installed")
    def test_lesson_decks_check(self):
        r = self.run_tool("tools/lesson_deck.py", "check")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)


if __name__ == "__main__":
    unittest.main()
