#!/usr/bin/env python3
"""Generic Multi-Country Sponsorship Intelligence, Permit Gate & 30-Day Company Research Cache.

Plug in any country's public employer sponsor list (`07-markets/<cc>/sponsors.json` or `.csv`)
to evaluate postings with deterministic, quote-backed work-authorization screening:
  - Employer legal-suffix normalization & sponsor registry lookup
  - `permit_gate` enum: PASS | FAIL | FLAG | UNVERIFIED
  - Bare-eligibility trap detector ("must be legally authorized to work" without sponsorship text)
  - Optional language-exemption quarantine (quarantines postings that rely on an uncertified language route)
  - Optional excluded-region filter (configured by the candidate, never hardcoded)
  - `source_host` verification (flags suspicious redirect domains vs known ATS / job boards)
  - Per-posting manual gate overrides (`07-markets/<cc>/gate-overrides.toml`)
  - 30-day cached local company dossier in `09-dashboard/workspace.db`

Usage:
  python tools/sponsorship.py lookup "Northwind Logistics Inc." --registry 07-markets/ex/sponsors.json
  python tools/sponsorship.py evaluate --company "Northwind" --text-file posting.md [--registry <path>] [--url <url>]
  python tools/sponsorship.py override <posting_key> --gate PASS --notes "Recruiter confirmed sponsorship"
  python tools/sponsorship.py research "Northwind Logistics" [--country ex] [--refresh]
"""
from __future__ import annotations

import argparse
import csv
import datetime as dt
import json
import re
import sqlite3
import tomllib
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DB = ROOT / "09-dashboard" / "workspace.db"
MARKETS_DIR = ROOT / "07-markets"

LEGAL_SUFFIXES = (
    "incorporated", "corporation", "limited", "company", "technologies", "technology",
    "solutions", "holdings", "services", "group", "international", "global",
    "inc", "ltd", "llc", "llp", "lp", "corp", "co", "plc", "gmbh", "ulc", "bv", "sa", "ag", "pty",
)

KNOWN_JOB_HOSTS = {
    "linkedin.com", "indeed.com", "glassdoor.com", "greenhouse.io", "boards.greenhouse.io",
    "job-boards.greenhouse.io", "lever.co", "jobs.lever.co", "ashbyhq.com", "jobs.ashbyhq.com",
    "myworkdayjobs.com", "smartrecruiters.com", "jobs.smartrecruiters.com", "icims.com",
    "bamboohr.com", "workable.com", "recruitee.com", "breezy.hr", "freehire.me",
    "oraclecloud.com", "successfactors.com", "taleo.net", "wellfound.com", "otta.com",
}

FAIL_PATTERNS = [
    re.compile(r"\b(?:no|not|cannot|unable to|will not|does not|do not)\s+(?:offer|provide|support)?\s*(?:visa\s+)?sponsorship\b", re.I),
    re.compile(r"\b(?:sponsorship\s+is\s+not\s+available|without\s+(?:requiring\s+)?(?:visa\s+)?sponsorship)\b", re.I),
    re.compile(r"\b(?:citizens?\s+only|permanent\s+residents?\s+only|must\s+be\s+a\s+(?:citizen|permanent\s+resident))\b", re.I),
    re.compile(r"\b(?:top\s+secret|secret\s+clearance|security\s+clearance\s+required.*citizen)\b", re.I),
]

PASS_PATTERNS = [
    re.compile(r"\b(?:visa\s+sponsorship\s+(?:is\s+)?(?:available|offered|provided)|we\s+sponsor\s+visas?|relocation\s+and\s+(?:visa|work\s+permit)\s+support)\b", re.I),
    re.compile(r"\b(?:lmia\s+support|global\s+talent\s+stream|h-?1b\s+(?:sponsorship|transfer)|skilled\s+worker\s+visa\s+sponsorship|eu\s+blue\s+card\s+support)\b", re.I),
]

BARE_ELIGIBILITY_PATTERNS = [
    re.compile(r"\b(?:must\s+be\s+(?:legally\s+)?(?:authorized|eligible)\s+to\s+work\s+in\b[^.\n]{0,80})", re.I),
    re.compile(r"\b(?:legally\s+entitled\s+to\s+work\s+in\b[^.\n]{0,80})", re.I),
    re.compile(r"\b(?:valid\s+work\s+permit\s+required\b[^.\n]{0,80})", re.I),
]

LANG_EXEMPTION_PATTERNS = [
    re.compile(r"\b(?:francophone\s+mobility|c16\s+exemption|french\s+(?:required|mandatory|fluency)|bilingual\s+french|must\s+speak\s+(?:german|french|dutch|japanese))\b", re.I),
]


def normalize_company(name: str) -> str:
    s = re.sub(r"[^a-z0-9\s]", " ", (name or "").lower())
    tokens = [t for t in s.split() if t and t not in LEGAL_SUFFIXES]
    return " ".join(tokens).strip()


def load_sponsor_registry(registry_path: Path) -> list[dict]:
    if not registry_path or not registry_path.exists():
        return []
    if registry_path.suffix.lower() == ".json":
        raw = json.loads(registry_path.read_text(encoding="utf-8"))
        entries = raw.get("employers", raw) if isinstance(raw, dict) else raw
        out = []
        for row in entries:
            if not isinstance(row, dict):
                continue
            name = str(row.get("name", "")).strip()
            aliases = [str(a).strip() for a in row.get("aliases", []) if str(a).strip()]
            out.append({
                "name": name,
                "normalized": normalize_company(name),
                "aliases_norm": [normalize_company(a) for a in aliases],
                "stream": str(row.get("stream", "")),
                "approval_count": int(row.get("approval_count", 0) or 0),
                "locations": row.get("locations", []),
                "last_verified": str(row.get("last_verified", "")),
                "notes": str(row.get("notes", "")),
            })
        return out
    if registry_path.suffix.lower() == ".csv":
        out = []
        with registry_path.open("r", encoding="utf-8-sig", newline="") as f:
            for row in csv.DictReader(f):
                name = str(row.get("employer") or row.get("name") or row.get("Employer") or "").strip()
                if not name:
                    continue
                out.append({
                    "name": name,
                    "normalized": normalize_company(name),
                    "aliases_norm": [],
                    "stream": str(row.get("stream") or row.get("program") or ""),
                    "approval_count": int(row.get("approvals") or row.get("approval_count") or 1),
                    "locations": [str(row.get("location") or row.get("city") or "").strip()] if (row.get("location") or row.get("city")) else [],
                    "last_verified": str(row.get("updated") or row.get("year") or ""),
                    "notes": str(row.get("notes") or ""),
                })
        return out
    return []


def lookup_sponsor(company: str, registry: list[dict]) -> dict:
    q = normalize_company(company)
    if not q or not registry:
        return {"matched": False, "signal": "UNLISTED", "query_normalized": q, "match": None}
    for row in registry:
        if q == row["normalized"] or q in row["aliases_norm"]:
            return {
                "matched": True,
                "signal": "SPONSOR-VERIFIED" if row["approval_count"] >= 3 else "SPONSOR-HISTORICAL",
                "query_normalized": q,
                "match": row,
            }
    q_tokens = set(q.split())
    for row in registry:
        r_tokens = set(row["normalized"].split())
        if len(q_tokens) >= 1 and q_tokens == r_tokens:
            return {
                "matched": True,
                "signal": "SPONSOR-VERIFIED" if row["approval_count"] >= 3 else "SPONSOR-HISTORICAL",
                "query_normalized": q,
                "match": row,
            }
        if len(q_tokens) >= 2 and q_tokens.issubset(r_tokens):
            return {
                "matched": True,
                "signal": "SPONSOR-VERIFIED" if row["approval_count"] >= 3 else "SPONSOR-HISTORICAL",
                "query_normalized": q,
                "match": row,
            }
    return {"matched": False, "signal": "UNLISTED", "query_normalized": q, "match": None}


def check_source_host(url: str, company: str = "") -> dict:
    if not url:
        return {"host": "", "trusted": True, "warning": ""}
    parsed = urlparse(url)
    host = (parsed.hostname or "").lower()
    if not host:
        return {"host": "", "trusted": False, "warning": "Invalid or unparseable posting URL"}
    for known in KNOWN_JOB_HOSTS:
        if host == known or host.endswith("." + known):
            return {"host": host, "trusted": True, "warning": ""}
    comp_slug = re.sub(r"[^a-z0-9]", "", normalize_company(company))
    host_slug = re.sub(r"[^a-z0-9]", "", host)
    if comp_slug and len(comp_slug) >= 4 and comp_slug in host_slug:
        return {"host": host, "trusted": True, "warning": ""}
    return {
        "host": host,
        "trusted": False,
        "warning": f"Host '{host}' is not a known ATS/job board and does not match employer '{company}'; verify legitimacy before applying.",
    }


def load_overrides(overrides_path: Path) -> dict[str, dict]:
    if not overrides_path or not overrides_path.exists():
        return {}
    try:
        data = tomllib.loads(overrides_path.read_text(encoding="utf-8"))
        return data.get("overrides", {}) if isinstance(data, dict) else {}
    except Exception:
        return {}


def save_override(overrides_path: Path, posting_key: str, gate: str, notes: str) -> Path:
    overrides_path.parent.mkdir(parents=True, exist_ok=True)
    current = load_overrides(overrides_path)
    current[posting_key] = {
        "gate": gate.upper(),
        "notes": notes,
        "updated": dt.date.today().isoformat(),
    }
    lines = ["# Per-posting manual permit_gate overrides (candidate-verified)", ""]
    for k, v in sorted(current.items()):
        esc_notes = str(v.get("notes", "")).replace("\\", "\\\\").replace('"', '\\"')
        lines.append(f'[overrides."{k}"]')
        lines.append(f'gate = "{v.get("gate", "UNVERIFIED")}"')
        lines.append(f'notes = "{esc_notes}"')
        lines.append(f'updated = "{v.get("updated", dt.date.today().isoformat())}"')
        lines.append("")
    overrides_path.write_text("\n".join(lines), encoding="utf-8")
    return overrides_path


def evaluate_posting(
    company: str,
    text: str,
    *,
    registry: list[dict] | None = None,
    url: str = "",
    location: str = "",
    posting_key: str = "",
    overrides: dict[str, dict] | None = None,
    language_certified: bool = False,
    excluded_regions: list[str] | None = None,
) -> dict:
    """Evaluate a posting and return deterministic permit_gate + quotes + traps."""
    reg_hit = lookup_sponsor(company, registry or [])
    host_check = check_source_host(url, company)

    fail_quotes = [m.group(0).strip() for rx in FAIL_PATTERNS for m in rx.finditer(text)]
    pass_quotes = [m.group(0).strip() for rx in PASS_PATTERNS for m in rx.finditer(text)]
    bare_quotes = [m.group(0).strip() for rx in BARE_ELIGIBILITY_PATTERNS for m in rx.finditer(text)]
    lang_quotes = [m.group(0).strip() for rx in LANG_EXEMPTION_PATTERNS for m in rx.finditer(text)]

    bare_trap = bool(bare_quotes and not pass_quotes and not fail_quotes)
    quarantined = False
    quarantine_reason = ""
    if lang_quotes and not language_certified:
        quarantined = True
        quarantine_reason = f"Relies on uncertified language requirement/exemption ({lang_quotes[0]})"

    excluded_hit = ""
    if excluded_regions:
        loc_low = (location + " " + text[:400]).lower()
        for reg in excluded_regions:
            if reg.strip() and re.search(rf"\b{re.escape(reg.strip().lower())}\b", loc_low):
                excluded_hit = reg.strip()
                break

    # Determine permit_gate
    gate_reason = ""
    if fail_quotes:
        gate = "FAIL"
        gate_reason = f"Explicit restriction quote: {fail_quotes[0]}"
    elif excluded_hit:
        gate = "FAIL"
        gate_reason = f"Location matches candidate-excluded region: {excluded_hit}"
    elif quarantined:
        gate = "FLAG"
        gate_reason = quarantine_reason
    elif bare_trap:
        gate = "FLAG"
        gate_reason = f"Bare-eligibility boilerplate without explicit sponsorship clause: {bare_quotes[0]}"
    elif pass_quotes:
        gate = "PASS"
        gate_reason = f"Explicit sponsorship quote: {pass_quotes[0]}"
    elif reg_hit["matched"]:
        gate = "PASS"
        gate_reason = f"Employer matched verified sponsor registry ({reg_hit['signal']}: {reg_hit['match']['name']})"
    else:
        gate = "UNVERIFIED"
        gate_reason = "Posting is silent on sponsorship and employer is not in local sponsor registry"

    override_applied = None
    if posting_key and overrides and posting_key in overrides:
        ov = overrides[posting_key]
        gate = str(ov.get("gate", gate)).upper()
        gate_reason = f"Manual override ({ov.get('updated', '')}): {ov.get('notes', '')}"
        override_applied = ov

    return {
        "company": company,
        "posting_key": posting_key,
        "permit_gate": gate,
        "gate_reason": gate_reason,
        "sponsor_lookup": reg_hit,
        "bare_eligibility_trap": bare_trap,
        "quarantined": quarantined,
        "quarantine_reason": quarantine_reason,
        "excluded_region_hit": excluded_hit,
        "source_host": host_check,
        "quotes": {
            "fail": fail_quotes[:3],
            "pass": pass_quotes[:3],
            "bare_eligibility": bare_quotes[:3],
            "language_exemption": lang_quotes[:3],
        },
        "override": override_applied,
    }


def _init_research_db(db_path: Path) -> sqlite3.Connection:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    conn.execute("""
        CREATE TABLE IF NOT EXISTS company_research (
            company_norm TEXT NOT NULL,
            country TEXT NOT NULL,
            company_display TEXT NOT NULL,
            dossier_json TEXT NOT NULL,
            cached_at TEXT NOT NULL,
            PRIMARY KEY (company_norm, country)
        )
    """)
    conn.commit()
    return conn


def get_company_research(
    company: str,
    *,
    country: str = "global",
    registry_path: Path | None = None,
    db_path: Path = DEFAULT_DB,
    refresh: bool = False,
    ttl_days: int = 30,
) -> dict:
    """Return a 30-day cached local company intelligence dossier."""
    norm = normalize_company(company)
    cc = (country or "global").lower()
    now = dt.datetime.now(dt.timezone.utc)
    conn = _init_research_db(db_path)
    try:
        if not refresh:
            row = conn.execute(
                "SELECT dossier_json, cached_at FROM company_research WHERE company_norm = ? AND country = ?",
                (norm, cc),
            ).fetchone()
            if row:
                cached_dt = dt.datetime.fromisoformat(row["cached_at"].replace("Z", "+00:00"))
                if (now - cached_dt).days < ttl_days:
                    data = json.loads(row["dossier_json"])
                    data["cache_hit"] = True
                    data["cached_at"] = row["cached_at"]
                    return data

        # Auto-discover market registry if not explicitly provided
        reg_p = registry_path
        if reg_p is None and cc != "global":
            for cand in (MARKETS_DIR / cc / "sponsors.json", MARKETS_DIR / cc / "sponsors.csv"):
                if cand.exists():
                    reg_p = cand
                    break
        reg = load_sponsor_registry(reg_p) if reg_p else []
        hit = lookup_sponsor(company, reg)

        # Check local applications referencing this company
        apps_dir = ROOT / "03-applications"
        local_apps = []
        if apps_dir.exists():
            for d in sorted(apps_dir.iterdir()):
                if d.is_dir() and norm and norm.replace(" ", "-") in d.name.lower().replace("_", "-"):
                    local_apps.append(d.name)

        dossier = {
            "company": company,
            "company_normalized": norm,
            "country": cc,
            "sponsor_status": hit["signal"],
            "sponsor_record": hit["match"],
            "local_applications": local_apps,
            "cache_hit": False,
            "cached_at": now.strftime("%Y-%m-%dT%H:%M:%SZ"),
            "ttl_days": ttl_days,
            "next_steps": [
                "Verify public engineering blog / career site tech stack before tailoring.",
                "Confirm sponsor eligibility if sponsor_status is UNLISTED.",
            ],
        }
        conn.execute(
            "INSERT OR REPLACE INTO company_research (company_norm, country, company_display, dossier_json, cached_at) "
            "VALUES (?, ?, ?, ?, ?)",
            (norm, cc, company, json.dumps(dossier), dossier["cached_at"]),
        )
        conn.commit()
        return dossier
    finally:
        conn.close()


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Multi-country sponsorship intelligence & permit_gate evaluator")
    sub = ap.add_subparsers(dest="cmd", required=True)

    p_lk = sub.add_parser("lookup", help="Look up an employer in a local sponsor registry JSON/CSV")
    p_lk.add_argument("company")
    p_lk.add_argument("--registry", required=True)

    p_ev = sub.add_parser("evaluate", help="Evaluate posting text for permit_gate & bare-eligibility traps")
    p_ev.add_argument("--company", required=True)
    p_ev.add_argument("--text-file", required=True)
    p_ev.add_argument("--registry", default="")
    p_ev.add_argument("--url", default="")
    p_ev.add_argument("--location", default="")
    p_ev.add_argument("--posting-key", default="")
    p_ev.add_argument("--overrides", default="")
    p_ev.add_argument("--language-certified", action="store_true")
    p_ev.add_argument("--exclude-region", action="append", default=[])

    p_ov = sub.add_parser("override", help="Save a manual permit_gate override for a posting_key")
    p_ov.add_argument("posting_key")
    p_ov.add_argument("--gate", required=True, choices=["PASS", "FAIL", "FLAG", "UNVERIFIED"])
    p_ov.add_argument("--notes", required=True)
    p_ov.add_argument("--file", default=str(MARKETS_DIR / "gate-overrides.toml"))

    p_res = sub.add_parser("research", help="Get or refresh 30-day cached company dossier")
    p_res.add_argument("company")
    p_res.add_argument("--country", default="global")
    p_res.add_argument("--registry", default="")
    p_res.add_argument("--db", default=str(DEFAULT_DB))
    p_res.add_argument("--refresh", action="store_true")

    args = ap.parse_args(argv)
    if args.cmd == "lookup":
        reg = load_sponsor_registry(Path(args.registry))
        print(json.dumps(lookup_sponsor(args.company, reg), indent=2))
        return 0

    if args.cmd == "evaluate":
        reg = load_sponsor_registry(Path(args.registry)) if args.registry else []
        ovs = load_overrides(Path(args.overrides)) if args.overrides else {}
        txt = Path(args.text_file).read_text(encoding="utf-8", errors="replace")
        res = evaluate_posting(
            args.company,
            txt,
            registry=reg,
            url=args.url,
            location=args.location,
            posting_key=args.posting_key,
            overrides=ovs,
            language_certified=args.language_certified,
            excluded_regions=args.exclude_region,
        )
        print(json.dumps(res, indent=2))
        return 0

    if args.cmd == "override":
        p = save_override(Path(args.file), args.posting_key, args.gate, args.notes)
        print(json.dumps({"saved": str(p), "posting_key": args.posting_key, "gate": args.gate}, indent=2))
        return 0

    if args.cmd == "research":
        res = get_company_research(
            args.company,
            country=args.country,
            registry_path=Path(args.registry) if args.registry else None,
            db_path=Path(args.db),
            refresh=args.refresh,
        )
        print(json.dumps(res, indent=2))
        return 0

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
