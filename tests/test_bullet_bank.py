"""Tests for tools/bullet_bank.py - fact checks, ATS gates and impact scores for bullet wordings."""
import json
import subprocess
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

REPO = Path(__file__).resolve().parent.parent
TOOL = REPO / "tools" / "bullet_bank.py"

LEDGER = """### F-001 · Order API
- **Status:** confirmed

### F-002 · Latency number
- **Status:** open
"""


def bank(facts=("F-001",)):
    return {"resumes": {"M": "master"}, "points": [{
        "id": "P1", "title": "Order API", "used_in": ["M"], "keywords": ["Java", "Kafka"], "facts": list(facts),
        "variants": [
            {"id": "a", "angle": "current", "text": "Responsible for the order API in Java and Kafka.", "human": 1},
            {"id": "b", "angle": "who it served", "text": "Built a Java order API on Kafka so 40 store teams stopped re-keying orders by hand.", "human": 3},
            {"id": "c", "angle": "short", "text": "Built a Java order API.", "human": 2},
        ]}]}


class BulletBank(unittest.TestCase):
    def setUp(self):
        self._tmp = TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.tmp = Path(self._tmp.name)
        (self.tmp / "ledger.md").write_text(LEDGER, encoding="utf-8")

    def run_tool(self, doc, expect=0):
        (self.tmp / "bank.json").write_text(json.dumps(doc), encoding="utf-8")
        proc = subprocess.run([sys.executable, str(TOOL), "--data", str(self.tmp / "bank.json"), "--out", str(self.tmp / "bank.md"),
                               "--ledger", str(self.tmp / "ledger.md"), "--json"], capture_output=True, text=True, encoding="utf-8")
        self.assertEqual(proc.returncode, expect, proc.stderr)
        return json.loads(proc.stdout if expect == 0 else proc.stderr)

    def test_scores_gates_and_best_variant(self):
        out = self.run_tool(bank())
        p = out["points"][0]
        rows = {r["id"]: r for r in p["variants"]}
        self.assertTrue(rows["P1a"]["gates"])          # weak, non-past opener
        self.assertFalse(rows["P1b"]["gates"])
        self.assertEqual(rows["P1c"]["dropped"], ["Kafka"])
        self.assertEqual(p["best"], "P1b")
        self.assertIn("| P1b | who it served |", (self.tmp / "bank.md").read_text(encoding="utf-8"))

    def test_open_or_unknown_facts_are_refused(self):
        details = self.run_tool(bank(("F-002", "F-009")), expect=2)["details"]
        self.assertTrue(any("F-002 is open" in d for d in details))
        self.assertTrue(any("F-009 is not in" in d for d in details))


if __name__ == "__main__":
    unittest.main()
