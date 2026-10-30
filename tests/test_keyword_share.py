"""Tests for tools/keyword_share.py - posting keyword shares classified against skills.md."""
import json
import subprocess
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

REPO = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO / "tools"))
import keyword_share as ks  # noqa: E402

SKILLS = """# Skills inventory

## Skills

| Skill | Category | Level | Defend test | Last used | Evidence (facts, links) | Claimable? |
| --- | --- | --- | --- | --- | --- | --- |
| Java | language | production | pass | 2026 | F-001 | yes |
| Kubernetes | cloud | familiar | fail | 2025 | tutorial | no |

## Not claimable yet (gaps worth closing)

| Skill | Why not | What would make it claimable |
| --- | --- | --- |
| Kafka | never used | a project |
"""


def posting(body: str) -> str:
    return "URL: https://example.com/1\n---\n" + body + " Filler text. " * 30


class KeywordShare(unittest.TestCase):
    def setUp(self):
        self._tmp = TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.tmp = Path(self._tmp.name)
        (self.tmp / "skills.md").write_text(SKILLS, encoding="utf-8")
        d = self.tmp / "postings"
        d.mkdir()
        (d / "1.txt").write_text(posting("Java, Kubernetes and Kafka on AWS."), encoding="utf-8")
        (d / "2.txt").write_text(posting("Java and Kubernetes. Kafka is a plus."), encoding="utf-8")
        (d / "3.txt").write_text(posting("Java with Spring Boot."), encoding="utf-8")

    def test_skills_md_rows_are_classified_from_their_header(self):
        st = ks.skills_status(self.tmp / "skills.md")
        self.assertEqual(st["java"], "claimable")
        self.assertEqual(st["kubernetes"], "not-claimable")
        self.assertEqual(st["kafka"], "not-claimable")  # listed under "Not claimable yet"

    def test_shares_and_statuses(self):
        proc = subprocess.run([sys.executable, str(REPO / "tools" / "keyword_share.py"), "--postings", str(self.tmp / "postings"),
                               "--skills", str(self.tmp / "skills.md"), "--min", "1", "--json"],
                              capture_output=True, text=True, encoding="utf-8")
        self.assertEqual(proc.returncode, 0, proc.stderr)
        out = json.loads(proc.stdout)
        rows = {r["term"]: r for r in out["terms"]}
        self.assertEqual(out["postings"], 3)
        self.assertEqual((rows["Java"]["postings"], rows["Java"]["status"]), (3, "claimable"))
        self.assertEqual((rows["Kubernetes"]["postings"], rows["Kubernetes"]["status"]), (2, "not-claimable"))
        self.assertEqual(rows["AWS"]["status"], "missing")
        self.assertAlmostEqual(rows["Kafka"]["share"], 0.667, places=3)

    def test_status_filter_and_csv_snapshot(self):
        out_csv = self.tmp / "snap.csv"
        proc = subprocess.run([sys.executable, str(REPO / "tools" / "keyword_share.py"), "--postings", str(self.tmp / "postings"),
                               "--skills", str(self.tmp / "skills.md"), "--min", "1", "--status", "missing", "--json",
                               "--csv", str(out_csv)], capture_output=True, text=True, encoding="utf-8")
        self.assertEqual(proc.returncode, 0, proc.stderr)
        self.assertTrue(all(r["status"] == "missing" for r in json.loads(proc.stdout)["terms"]))
        self.assertIn("Java", out_csv.read_text(encoding="utf-8"))  # the snapshot keeps every status


if __name__ == "__main__":
    unittest.main()
