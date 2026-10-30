"""Tests for tools/divergence.py - the opt-in siloed-skills register."""
import json
import shutil
import subprocess
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

REPO = Path(__file__).resolve().parent.parent
TOOL = REPO / "tools" / "divergence.py"
SAMPLE = REPO / "templates" / "resume" / "deedy" / "resume.tex"

LEDGER = """### F-040 · Cloud project
- **Status:** confirmed

### F-041 · Draft
- **Status:** provisional
"""


class Divergence(unittest.TestCase):
    def setUp(self):
        self._tmp = TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        t = self.tmp = Path(self._tmp.name)
        (t / "ledger.md").write_text(LEDGER, encoding="utf-8")
        (t / "targets.md").write_text("| | |\n| --- | --- |\n| Siloed skills (opt-in) | off |\n", encoding="utf-8")
        for d in ("apps/acme_backend", "master"):
            (t / d).mkdir(parents=True)
        shutil.copy(SAMPLE, t / "master" / "resume.tex")
        src = SAMPLE.read_text(encoding="utf-8")
        assert "\\singleItem{Languages:}{" in src
        (t / "apps" / "acme_backend" / "resume.tex").write_text(src.replace("\\singleItem{Languages:}{", "\\singleItem{Languages:}{Rust, "), encoding="utf-8")

    def run_tool(self, *args, expect=0):
        t = self.tmp
        proc = subprocess.run([sys.executable, str(TOOL), "--dir", str(t / "up"), "--ledger", str(t / "ledger.md"), "--targets", str(t / "targets.md"),
                               "--apps", str(t / "apps"), "--master", str(t / "master"), "--today", "2026-01-10", *args],
                              capture_output=True, text=True, encoding="utf-8")
        self.assertEqual(proc.returncode, expect, proc.stdout + proc.stderr)
        return json.loads(proc.stdout if proc.stdout.strip() else proc.stderr)

    def add(self, expect=0):
        return self.run_tool("add", "--skill", "Rust", "--app", "acme_backend", "--where", "Skills: Languages",
                             "--quote", "add Rust to the Acme one, I'm learning it", "--basis", "course in progress", expect=expect)

    def turn_on(self):
        (self.tmp / "targets.md").write_text("| Siloed skills (opt-in) | on |\n", encoding="utf-8")

    def test_off_by_default_and_on_by_targets(self):
        self.assertIn("off", self.add(expect=1)["error"])
        self.turn_on()
        self.assertEqual(self.add()["row"], "D-01")
        self.assertEqual(self.add()["action"], "exists")
        view = (self.tmp / "up" / "resume-divergence.md").read_text(encoding="utf-8")
        self.assertIn("| D-01 | Rust | acme_backend | Skills: Languages | course in progress |", view)

    def test_check_flags_bullets_and_master_but_not_skills_lines(self):
        self.turn_on()
        self.add()
        self.assertTrue(self.run_tool("check")["ok"])
        app = self.tmp / "apps" / "acme_backend" / "resume.tex"
        src = app.read_text(encoding="utf-8")
        i = src.index("\\item ") + len("\\item ")
        app.write_text(src[:i] + "Rewrote a service in Rust and " + src[i:], encoding="utf-8")
        master = self.tmp / "master" / "resume.tex"
        master.write_text(master.read_text(encoding="utf-8").replace("\\singleItem{Languages:}{", "\\singleItem{Languages:}{Rust, "), encoding="utf-8")
        problems = [f["problem"] for f in self.run_tool("check", expect=2)["findings"]]
        self.assertTrue(any(p.startswith("in bullet") for p in problems), problems)
        self.assertIn("a siloed skill is on the master resume", problems)

    def test_sent_withdraw_and_real(self):
        self.turn_on()
        self.add()
        self.assertEqual(self.run_tool("sent", "--app", "acme_backend")["rows"], ["D-01"])
        self.assertIn("only a row not yet sent", self.run_tool("withdraw", "D-01", "--reason", "x", expect=1)["error"])
        self.assertIn("provisional", self.run_tool("real", "--skill", "rust", "--fact", "F-041", expect=1)["error"])
        self.assertEqual(self.run_tool("real", "--skill", "rust", "--fact", "F-040")["rows"], ["D-01"])
        self.assertIn("claimable, not siloed", self.add(expect=1)["error"])


if __name__ == "__main__":
    unittest.main()
