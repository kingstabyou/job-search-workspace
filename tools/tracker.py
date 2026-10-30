#!/usr/bin/env python3
"""The application tracker (03-applications/tracker.csv), written only through this tool.

/apply records a draft, /outcome moves it along, /interview and /rank read it. The
rules each command used to apply by hand to the CSV live here instead, so a comma
in a note or a stale row can't corrupt it.

Usage (from the workspace root; python3 on macOS/Linux):
  python tools/tracker.py slug --company C --role R
  python tools/tracker.py list [--open] [--company C] [--role R]
  python tools/tracker.py upsert --company C --role R [--fit N] [--source URL] [--deadline YYYY-MM-DD]
                                 [--channel X] [--sector X] [--role-type X] [--contact X] [--resume PATH] [--cover PATH]
  python tools/tracker.py status --company C --role R --status S [--date YYYY-MM-DD] [--note TEXT] [--force]
  python tools/tracker.py note --company C --role R --note TEXT [--undated]

Every command prints JSON. --tracker PATH and --today YYYY-MM-DD override the defaults (tests).

Rules:
  * upsert (by /apply): a company+role with an open row is updated (files, fit, source; a deadline
    only when given; an undated "redrafted" note; the date moves to today only while still drafted).
    No row, or only closed rows: a new `drafted` row is appended.
  * status (by /outcome): moving off `drafted` sets `date` to the submission date (--date, else
    today). A closed row changes only with --force. Each change appends a dated note.
  * days_quiet counts from the row's date or its latest dated note; follow-ups are notes
    "followed up YYYY-MM-DD".
"""
import argparse
import csv
import json
import re
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TRACKER = ROOT / "03-applications" / "tracker.csv"
HEADER = ["date", "company", "sector", "role", "role_type", "channel", "status", "contact_person", "fit_rating",
          "notes", "cv_file", "cover_letter_file", "source", "deadline"]
STATUSES = ["drafted", "applied", "interview", "offer", "hired", "rejected", "no_response", "offer_declined", "withdrawn"]
FINAL = {"hired", "rejected", "no_response", "offer_declined", "withdrawn", "no response", "offer declined"}
DATE = re.compile(r"\b(\d{4}-\d{2}-\d{2})\b")
FOLLOWUP = re.compile(r"followed up (\d{4}-\d{2}-\d{2})")


class TrackerError(Exception):
    pass


def slug(company: str, role: str) -> str:
    part = lambda s: re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-") or "unknown"
    return f"{part(company)}_{part(role)}"


def read(path: Path) -> tuple[list[str], list[dict]]:
    if not path.is_file():
        return list(HEADER), []
    with path.open(encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        header = list(reader.fieldnames or HEADER)
        rows = [dict(r) for r in reader]
    for col in HEADER:  # older trackers: add missing columns at the end, never reorder
        if col not in header:
            header.append(col)
    return header, rows


def write(path: Path, header: list[str], rows: list[dict]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".csv.tmp")
    with tmp.open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=header, extrasaction="ignore")
        w.writeheader()
        for r in rows:
            w.writerow({k: (r.get(k) or "") for k in header})
    tmp.replace(path)


def is_open(row: dict) -> bool:
    return (row.get("status") or "").strip().lower() not in FINAL


def matches(rows: list[dict], company: str, role: str | None) -> list[int]:
    c = company.strip().lower()
    return [i for i, r in enumerate(rows)
            if (r.get("company") or "").strip().lower() == c and (role is None or (r.get("role") or "").strip().lower() == role.strip().lower())]


def append_note(row: dict, text: str) -> None:
    text = re.sub(r"\s+", " ", text).strip()
    row["notes"] = f"{row['notes']}; {text}" if row.get("notes") else text


def describe(row: dict, today: date) -> dict:
    out = dict(row)
    out["folder"] = f"03-applications/{slug(row.get('company') or '', row.get('role') or '')}"
    out["open"] = is_open(row)
    status = (row.get("status") or "").strip().lower()
    dates = [d for d in [row.get("date") or ""] + DATE.findall(row.get("notes") or "") if DATE.fullmatch(d.strip())]
    last = max(dates) if dates else None
    out["followups"] = len(FOLLOWUP.findall(row.get("notes") or ""))
    out["days_quiet"] = None
    if last and out["open"] and status != "drafted":
        try:
            out["days_quiet"] = (today - date.fromisoformat(last)).days
        except ValueError:
            pass
    out["deadline_flag"] = None
    if row.get("deadline") and out["open"]:
        try:
            days = (date.fromisoformat(row["deadline"].strip()) - today).days
            out["deadline_flag"] = "passed" if days < 0 else "soon" if days <= 7 else None
        except ValueError:
            out["deadline_flag"] = "unparseable"
    return out


def one(rows: list[dict], company: str, role: str) -> int:
    hits = matches(rows, company, role)
    if not hits:
        raise TrackerError(f"no tracker row for {company} / {role}")
    open_hits = [i for i in hits if is_open(rows[i])]
    return (open_hits or hits)[-1]


def cmd_upsert(a, rows, today):
    hits = [i for i in matches(rows, a.company, a.role) if is_open(rows[i])]
    files = {"cv_file": a.resume, "cover_letter_file": a.cover, "fit_rating": a.fit, "source": a.source}
    if hits:
        row = rows[hits[-1]]
        for k, v in files.items():
            if v is not None:
                row[k] = str(v)
        if a.deadline:
            row["deadline"] = a.deadline
        for k, v in (("channel", a.channel), ("sector", a.sector), ("role_type", a.role_type), ("contact_person", a.contact)):
            if v and not row.get(k):
                row[k] = v
        append_note(row, "redrafted")  # undated on purpose: a redraft is not contact with the employer
        if (row.get("status") or "").strip().lower() == "drafted":
            row["date"] = today.isoformat()
        return "updated", row
    row = {k: "" for k in HEADER}
    row.update(date=today.isoformat(), company=a.company.strip(), role=a.role.strip(), status="drafted",
               channel=a.channel or "", sector=a.sector or "", role_type=a.role_type or "", contact_person=a.contact or "",
               deadline=a.deadline or "", **{k: "" if v is None else str(v) for k, v in files.items()})
    rows.append(row)
    return "appended", row


def cmd_status(a, rows, today):
    new = a.status.strip().lower().replace(" ", "_")
    if new not in STATUSES:
        raise TrackerError(f"unknown status '{a.status}'; use one of {', '.join(STATUSES)}")
    row = rows[one(rows, a.company, a.role)]
    old = (row.get("status") or "").strip().lower()
    if not is_open(row) and not a.force:
        raise TrackerError(f"{a.company} / {a.role} is closed ({old}); pass --force to change it")
    when = a.date or today.isoformat()
    if old == "drafted" and new != "drafted":
        row["date"] = when  # the date column means "applied on" once the documents were sent
    row["status"] = new
    append_note(row, f"{new} {when}" + (f": {a.note}" if a.note else ""))
    return "status", row


def cmd_note(a, rows, today):
    row = rows[one(rows, a.company, a.role)]
    append_note(row, a.note if a.undated else f"{a.note} {today.isoformat()}")
    return "noted", row


def main() -> int:
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")
        except AttributeError:
            pass
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--tracker", default=str(TRACKER))
    ap.add_argument("--today")
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("slug")
    s.add_argument("--company", required=True)
    s.add_argument("--role", required=True)
    s = sub.add_parser("list")
    s.add_argument("--open", action="store_true")
    s.add_argument("--company")
    s.add_argument("--role")
    s = sub.add_parser("upsert")
    for flag in ("--company", "--role"):
        s.add_argument(flag, required=True)
    for flag in ("--source", "--deadline", "--channel", "--sector", "--role-type", "--contact", "--resume", "--cover"):
        s.add_argument(flag)
    s.add_argument("--fit", type=int)
    s = sub.add_parser("status")
    for flag in ("--company", "--role", "--status"):
        s.add_argument(flag, required=True)
    s.add_argument("--date")
    s.add_argument("--note")
    s.add_argument("--force", action="store_true")
    s = sub.add_parser("note")
    for flag in ("--company", "--role", "--note"):
        s.add_argument(flag, required=True)
    s.add_argument("--undated", action="store_true")
    a = ap.parse_args()

    today = date.fromisoformat(a.today) if a.today else date.today()
    for value in (getattr(a, "deadline", None), getattr(a, "date", None)):
        if value and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
            print(json.dumps({"error": f"dates are YYYY-MM-DD, got '{value}'"}), file=sys.stderr)
            return 1
    if a.cmd == "slug":
        print(json.dumps({"slug": slug(a.company, a.role), "folder": f"03-applications/{slug(a.company, a.role)}"}))
        return 0
    path = Path(a.tracker)
    header, rows = read(path)
    try:
        if a.cmd == "list":
            sel = [r for r in rows if (not a.open or is_open(r))]
            if a.company:
                sel = [rows[i] for i in matches(rows, a.company, a.role) if rows[i] in sel]
            print(json.dumps({"tracker": str(path), "rows": [describe(r, today) for r in sel]}, indent=1, ensure_ascii=False))
            return 0
        action, row = {"upsert": cmd_upsert, "status": cmd_status, "note": cmd_note}[a.cmd](a, rows, today)
    except TrackerError as e:
        print(json.dumps({"error": str(e)}), file=sys.stderr)
        return 1
    write(path, header, rows)
    print(json.dumps({"action": action, "row": describe(row, today)}, indent=1, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
