"""Tests for tools/gaps.py - the skill gap tracker's rules for /rank, /apply and /upskill."""
import json
import subprocess
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

REPO = Path(__file__).resolve().parent.parent
TOOL = REPO / "tools" / "gaps.py"

LEDGER = """# Fact ledger

## Facts

### F-001 · Kubernetes deployment project
- **Status:** confirmed
- **Current:** Deployed a personal service on Kubernetes

### F-002 · AWS course
- **Status:** provisional
- **Current:** Took an AWS course
"""


class GapsCase(unittest.TestCase):
    def setUp(self):
        self._tmp = TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.dir = Path(self._tmp.name) / "05-upskilling"
        self.ledger = Path(self._tmp.name) / "fact-ledger.md"
        self.ledger.write_text(LEDGER, encoding="utf-8")

    def run_tool(self, *args, expect=0):
        proc = subprocess.run([sys.executable, str(TOOL), "--dir", str(self.dir), "--ledger", str(self.ledger),
                               "--today", "2026-10-29", *args], capture_output=True, text=True, encoding="utf-8")
        self.assertEqual(proc.returncode, expect, proc.stderr)
        return json.loads(proc.stdout if expect == 0 else proc.stderr)

    def gaps(self, status="open"):
        return {g["id"]: g for g in self.run_tool("list", "--status", status)["gaps"]}

    def seed(self):
        self.run_tool("add", "--gap", "Kubernetes in production", "--category", "Cloud", "--project", "yes")
        self.run_tool("add", "--gap", "AWS", "--category", "Cloud")
        self.run_tool("add", "--gap", "Amazon Web Services", "--category", "Cloud")


class Add(GapsCase):
    def test_ids_are_sequential_and_duplicates_are_reported(self):
        self.seed()
        self.assertEqual(sorted(self.gaps()), ["G-01", "G-02", "G-03"])
        out = self.run_tool("add", "--gap", "kubernetes in production ", "--category", "Cloud")
        self.assertEqual((out["action"], out["gap"]["id"]), ("exists", "G-01"))
        self.assertTrue((self.dir / "gap-tracker.md").is_file())


class Log(GapsCase):
    def test_distinct_postings_and_required_counts(self):
        self.seed()
        self.run_tool("log", "--gap", "G-01,G-02", "--posting", "https://Jobs.Example.com/1/", "--source", "/rank", "--required", "required")
        out = self.run_tool("log", "--gap", "G-01", "--posting", "https://jobs.example.com/1", "--source", "/apply")
        self.assertEqual(out["already_logged"], ["G-01"])
        self.run_tool("log", "--gap", "G-01", "--posting", "03-applications/acme_dev", "--source", "/apply", "--required", "preferred")
        g = self.gaps()
        self.assertEqual((g["G-01"]["postings"], g["G-01"]["required_in"]), (2, 1))
        self.assertEqual(g["G-02"]["postings"], 1)
        logged = self.run_tool("list", "--posting", "https://jobs.example.com/1")["gaps"]
        self.assertEqual(sorted(r["id"] for r in logged), ["G-01", "G-02"])

    def test_unknown_gap_is_an_error(self):
        self.assertIn("no gap", self.run_tool("log", "--gap", "G-09", "--posting", "x", "--source", "/rank", expect=1)["error"])


class Merge(GapsCase):
    def test_merged_evidence_counts_once_under_the_target(self):
        self.seed()
        self.run_tool("log", "--gap", "G-02", "--posting", "p1", "--source", "/rank")
        self.run_tool("log", "--gap", "G-03", "--posting", "p1", "--source", "/rank")
        self.run_tool("log", "--gap", "G-03", "--posting", "p2", "--source", "/rank")
        self.run_tool("merge", "G-03", "--into", "G-02")
        g = self.gaps()
        self.assertNotIn("G-03", g)
        self.assertEqual(g["G-02"]["postings"], 2)
        out = self.run_tool("log", "--gap", "G-03", "--posting", "p3", "--source", "/apply")
        self.assertEqual(out["added"], ["G-02"])  # logged against the merged gap, lands on its target


class Close(GapsCase):
    def test_close_needs_a_confirmed_ledger_fact(self):
        self.seed()
        self.assertIn("not in", self.run_tool("close", "G-01", "--fact", "F-009", "--evidence", "repo", expect=1)["error"])
        self.assertIn("provisional", self.run_tool("close", "G-02", "--fact", "F-002", "--evidence", "course", expect=1)["error"])
        out = self.run_tool("close", "G-01", "--fact", "f-001", "--evidence", "github.com/example/k8s-demo")
        self.assertEqual(out["fact"], "F-001")
        self.assertIn("G-01", self.gaps("closed"))
        self.assertIn("is closed", self.run_tool("close", "G-01", "--fact", "F-001", "--evidence", "again", expect=1)["error"])
        view = (self.dir / "gap-tracker.md").read_text(encoding="utf-8")
        self.assertIn("| G-01 | Kubernetes in production | 2026-10-29 |", view)


if __name__ == "__main__":
    unittest.main()
