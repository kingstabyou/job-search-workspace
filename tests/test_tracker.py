"""Tests for tools/tracker.py - the application tracker's rules for /apply and /outcome."""
import csv
import json
import subprocess
import sys
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

REPO = Path(__file__).resolve().parent.parent
TOOL = REPO / "tools" / "tracker.py"
sys.path.insert(0, str(REPO / "tools"))
import rank_state  # noqa: E402  (reads the same tracker for /rank's exclusions)


class TrackerCase(unittest.TestCase):
    def setUp(self):
        self._tmp = TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.path = Path(self._tmp.name) / "tracker.csv"

    def run_tool(self, *args, today="2026-10-29", expect=0):
        proc = subprocess.run([sys.executable, str(TOOL), "--tracker", str(self.path), "--today", today, *args],
                              capture_output=True, text=True, encoding="utf-8")
        self.assertEqual(proc.returncode, expect, proc.stderr)
        return json.loads(proc.stdout if expect == 0 else proc.stderr)

    def rows(self):
        with self.path.open(encoding="utf-8", newline="") as f:
            return list(csv.DictReader(f))

    def draft(self, **extra):
        args = ["upsert", "--company", "Acme", "--role", "Backend Engineer", "--fit", "72",
                "--resume", "03-applications/acme_backend-engineer/resume.pdf"]
        for k, v in extra.items():
            args += [f"--{k.replace('_', '-')}", v]
        return self.run_tool(*args)


class Slug(TrackerCase):
    def test_slug_is_one_folder_level(self):
        out = self.run_tool("slug", "--company", "Acme & Co.", "--role", "Sr. Engineer / Payments")
        self.assertEqual(out["slug"], "acme-co_sr-engineer-payments")


class Upsert(TrackerCase):
    def test_new_row_is_drafted_with_the_standard_header(self):
        out = self.draft(deadline="2026-11-05", source="https://example.com/jobs/1")
        self.assertEqual(out["action"], "appended")
        with self.path.open(encoding="utf-8") as f:
            self.assertEqual(f.readline().strip().split(","), [
                "date", "company", "sector", "role", "role_type", "channel", "status", "contact_person", "fit_rating",
                "notes", "cv_file", "cover_letter_file", "source", "deadline"])
        row = self.rows()[0]
        self.assertEqual((row["status"], row["date"], row["fit_rating"], row["deadline"]), ("drafted", "2026-10-29", "72", "2026-11-05"))
        self.assertEqual(out["row"]["deadline_flag"], "soon")

    def test_open_row_is_updated_not_duplicated_and_a_missing_deadline_is_not_a_correction(self):
        self.draft(deadline="2026-11-20")
        out = self.run_tool("upsert", "--company", "ACME", "--role", "backend engineer", "--fit", "80", today="2026-10-30")
        self.assertEqual(out["action"], "updated")
        rows = self.rows()
        self.assertEqual(len(rows), 1)
        self.assertEqual((rows[0]["fit_rating"], rows[0]["deadline"], rows[0]["date"]), ("80", "2026-11-20", "2026-10-30"))
        self.assertEqual(rows[0]["notes"], "redrafted")

    def test_applied_row_keeps_its_date_and_status_when_redrafted(self):
        self.draft()
        self.run_tool("status", "--company", "Acme", "--role", "Backend Engineer", "--status", "applied", "--date", "2026-10-30")
        self.run_tool("upsert", "--company", "Acme", "--role", "Backend Engineer", today="2026-11-02")
        row = self.rows()[0]
        self.assertEqual((row["status"], row["date"]), ("applied", "2026-10-30"))

    def test_closed_row_gets_a_new_row(self):
        self.draft()
        self.run_tool("status", "--company", "Acme", "--role", "Backend Engineer", "--status", "rejected")
        out = self.draft()
        self.assertEqual(out["action"], "appended")
        self.assertEqual([r["status"] for r in self.rows()], ["rejected", "drafted"])


class Status(TrackerCase):
    def test_leaving_drafted_sets_the_submission_date_and_notes_with_commas_stay_in_one_column(self):
        self.draft()
        self.run_tool("status", "--company", "Acme", "--role", "Backend Engineer", "--status", "applied",
                      "--date", "2026-10-31", "--note", "via portal, referral from a friend", today="2026-11-01")
        row = self.rows()[0]
        self.assertEqual(row["date"], "2026-10-31")
        self.assertEqual(row["notes"], "applied 2026-10-31: via portal, referral from a friend")
        self.assertEqual(row["cv_file"], "03-applications/acme_backend-engineer/resume.pdf")

    def test_unknown_status_and_closed_rows_are_refused(self):
        self.draft()
        err = self.run_tool("status", "--company", "Acme", "--role", "Backend Engineer", "--status", "ghosted", expect=1)
        self.assertIn("unknown status", err["error"])
        self.run_tool("status", "--company", "Acme", "--role", "Backend Engineer", "--status", "withdrawn")
        err = self.run_tool("status", "--company", "Acme", "--role", "Backend Engineer", "--status", "applied", expect=1)
        self.assertIn("closed", err["error"])
        self.run_tool("status", "--company", "Acme", "--role", "Backend Engineer", "--status", "applied", "--force")

    def test_legacy_space_spelling_counts_as_final(self):
        self.path.write_text("date,company,sector,role,role_type,channel,status,contact_person,fit_rating,notes,"
                             "cv_file,cover_letter_file,source\n2026-09-01,Acme,,Dev,,,no response,,,,,,\n", encoding="utf-8")
        out = self.run_tool("list", "--open")
        self.assertEqual(out["rows"], [])
        self.run_tool("upsert", "--company", "Acme", "--role", "Dev")
        self.assertEqual(len(self.rows()), 2)
        self.assertIn("deadline", self.rows()[0])  # missing column added at the end


class ListAndNotes(TrackerCase):
    def test_days_quiet_counts_from_the_latest_dated_note_and_followups_are_counted(self):
        self.draft()
        self.run_tool("status", "--company", "Acme", "--role", "Backend Engineer", "--status", "applied", "--date", "2026-10-01")
        self.run_tool("note", "--company", "Acme", "--role", "Backend Engineer", "--note", "followed up", today="2026-10-12")
        out = self.run_tool("list", "--open", today="2026-10-29")
        row = out["rows"][0]
        self.assertEqual((row["days_quiet"], row["followups"]), (17, 1))
        self.assertEqual(row["folder"], "03-applications/acme_backend-engineer")

    def test_drafted_rows_are_never_quiet_but_show_a_passed_deadline(self):
        self.draft(deadline="2026-10-20")
        row = self.run_tool("list")["rows"][0]
        self.assertIsNone(row["days_quiet"])
        self.assertEqual(row["deadline_flag"], "passed")

    def test_rank_state_excludes_tracked_company_and_role(self):
        self.draft()
        self.assertIn((rank_state.norm("Acme"), rank_state.norm("Backend Engineer")), rank_state.tracker_pairs(self.path))


if __name__ == "__main__":
    unittest.main()
