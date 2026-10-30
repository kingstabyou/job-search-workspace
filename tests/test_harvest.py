"""Tests for tools/harvest.py - the plan file, merging discovery output, and the worker record."""
import json
import os
import subprocess
import sys
import unittest
from datetime import date, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory

REPO = Path(__file__).resolve().parent.parent
TOOL = REPO / "tools" / "harvest.py"
TODAY = date.today()


class HarvestCase(unittest.TestCase):
    def setUp(self):
        self._tmp = TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.repo = Path(self._tmp.name) / "harvest"
        self.repo.mkdir()

    def run_tool(self, *args, expect=0):
        proc = subprocess.run([sys.executable, str(TOOL), "--repo", str(self.repo), *args],
                              capture_output=True, text=True, encoding="utf-8", env={**os.environ, "PYTHONIOENCODING": "utf-8"})
        self.assertEqual(proc.returncode, expect, proc.stdout + proc.stderr)
        return proc

    def write_plan(self, calls, **extra):
        (self.repo / "plan.json").write_text(json.dumps({"country": {"code": "GB", "name": "United Kingdom"}, "calls": calls, **extra}),
                                             encoding="utf-8")

    def manifest(self):
        return json.loads((self.repo / "manifest.json").read_text(encoding="utf-8"))["entries"]

    def fake_discovery(self, calls: dict, day="2026-10-20"):
        """calls: {"skill/label": (results, any_age)} as `discover` would have recorded them."""
        base = self.repo / "discovery" / day
        record = {}
        for cid, (results, any_age) in calls.items():
            f = base / f"{cid}.json"
            f.parent.mkdir(parents=True, exist_ok=True)
            f.write_text(json.dumps({"results": results}), encoding="utf-8")
            record[cid] = {"skill": cid.split("/")[0], "state": "ok", "any_age": any_age,
                           "file": f.relative_to(self.repo).as_posix(), "results": len(results)}
        (base / "calls.json").write_text(json.dumps(record), encoding="utf-8")
        return day


class Plan(HarvestCase):
    def test_print_fills_the_window_and_flags_missing_plan(self):
        self.assertIn("plan.json", self.run_tool("discover", "--print", expect=1).stderr)
        self.write_plan([{"skill": "linkedin-search", "label": "java-p1", "args": ["search", "-q", "java", "--jobage", "{days}"]}])
        out = self.run_tool("discover", "--print", "--days", "14").stdout
        self.assertIn("[todo] bun run .agents/skills/linkedin-search/cli/src/cli.ts search -q java --jobage 14", out)

    def test_duplicate_labels_are_rejected(self):
        call = {"skill": "linkedin-search", "label": "same", "args": ["search"]}
        self.write_plan([call, call])
        self.assertIn("duplicate", self.run_tool("discover", "--print", expect=1).stderr)


class Add(HarvestCase):
    def setUp(self):
        super().setUp()
        self.write_plan([], title_screen_out=r"\bnurse\b")
        (self.repo / "manifest.json").write_text(json.dumps({"version": 1, "since": (TODAY - timedelta(days=21)).isoformat(), "entries": {}}),
                                                 encoding="utf-8")

    def row(self, n, title="Java Developer", days_old=2, **extra):
        return {"url": f"https://jobs.example.com/{n}", "title": title, "company": f"Example {n}", "location": "London",
                "date": (TODAY - timedelta(days=days_old)).isoformat(), **extra}

    def test_window_title_screen_any_age_and_inline_text(self):
        day = self.fake_discovery({
            "linkedin-search/java-p1": ([self.row(1), self.row(2, days_old=60), self.row(3, title="Night Nurse"), self.row(1)], False),
            "freehire-search/java-p1": ([self.row(4, description="Full posting text. " * 30)], False),
            "ats-boards-search/register": ([self.row(5, days_old=200, sponsor=True)], True),
        })
        stats = json.loads(self.run_tool("add", "--date", day).stdout)
        self.assertEqual(stats["older_than_window"], 1)
        self.assertEqual(stats["screened_out_title"], 1)
        self.assertEqual(stats["already_in_manifest"], 1)
        self.assertEqual(stats["text_from_search"], 1)
        entries = {e["url"].rsplit("/", 1)[1]: e for e in self.manifest().values()}
        self.assertEqual(sorted(entries), ["1", "4", "5"])
        self.assertEqual(entries["4"]["state"], "fetched")
        self.assertTrue((self.repo / entries["4"]["text"]).is_file())
        self.assertTrue(entries["5"]["sponsor"])
        self.assertEqual(entries["1"]["country"], "GB")


class WorkerRecord(HarvestCase):
    def test_claim_extract_and_index(self):
        self.write_plan([])
        (self.repo / "manifest.json").write_text(json.dumps({"version": 1, "since": "2026-10-01", "entries": {}}), encoding="utf-8")
        day = self.fake_discovery({"freehire-search/q": ([{"url": "https://jobs.example.com/9", "title": "Backend Engineer",
                                                          "company": "Example", "date": TODAY.isoformat(),
                                                          "description": "Posting body. " * 40}], False)})
        self.run_tool("add", "--date", day)
        out = self.run_tool("claim", "--stage", "extract", "--size", "5", "--batches", "1").stdout
        batch = json.loads(out)["batches"][0]["batch"] if out.strip().startswith("{") else out.split()[0]
        key = next(iter(self.manifest()))
        details = {"is_posting": True, "matches_listing": True, "title": "Backend Engineer", "company": "Example",
                   "summary": "Builds APIs.", "must_have": ["Java"], "nice_to_have": [], "tech_stack": ["Java", "Kafka"],
                   "responsibilities": [], "languages": [], "contacts": [], "employment": {"value": "permanent"},
                   "work_auth": {"label": "silent", "quotes": []}, "seniority": {"level": "mid", "years": 3},
                   "work_mode": "hybrid", "salary": None}
        f = Path(self._tmp.name) / "d.json"
        f.write_text(json.dumps(details), encoding="utf-8")
        self.run_tool("extract", key, "--details-file", str(f), "--batch", batch)
        self.assertEqual(self.manifest()[key]["state"], "extracted")
        self.run_tool("index")
        self.assertIn("Kafka", (self.repo / "INDEX.md").read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
