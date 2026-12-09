#!/usr/bin/env python3
"""Optional Dual-Agent Asynchronous Sync Bridge (e.g., Claude Code <-> Gemini/Antigravity).

Single-agent users do not need this tool: every command in this workspace works standalone
with either Claude Code or Gemini. For power users running two agents (e.g., Agent A guarding
strict Lane 1 & scraping, Agent B running Lanes 2A/2B positioning, Retro-Arch & SM-2 Dojo),
this bridge syncs both sides via typed, validated Markdown envelopes in a local folder
(`09-dashboard/sync-inbox/`, git-ignored).

Five typed envelopes:
  - fact-update      Confirmed answers or corrections (strictly blocks [RETRO-ARCH]/[SCENARIO]!)
  - app-outcome      Bidirectional application status, PDF hash v-<8hex> & divergence_skills[]
  - lab-graduated    Verified Twin Lab / portfolio repo proof (commit SHA + repo URL -> [LAB])
  - prep-signal      Real interview questions (wt-3), 0-3 topic ratings & study shelf updates
  - feature-contract Shared schema/rule contract changes

Usage:
  python tools/sync_bridge.py status [--inbox-root DIR]
  python tools/sync_bridge.py draft --type <type> --slug <slug> --title "<T>" --ids "agent-a:F-01" --body "..."
  python tools/sync_bridge.py push [--dry-run] [--force]
  python tools/sync_bridge.py pull
  python tools/sync_bridge.py archive --file <name.md>
  python tools/sync_bridge.py graduate-lab --lab <id> --commit <sha> [--repo-url URL] [--skills "K8s,Helm"]
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_INBOX_ROOT = ROOT / "09-dashboard" / "sync-inbox"
VALID_TYPES = ("fact-update", "app-outcome", "lab-graduated", "prep-signal", "feature-contract")

ID_NAMESPACE_RX = re.compile(r"^[a-z0-9][a-z0-9_-]*:[A-Za-z0-9_.-]+$")
PII_GUARD_RX = [
    (re.compile(r"\b\d{3}[-\s]\d{3}[-\s]\d{3}\b"), "SIN/SSN-like 9-digit sequence"),
    (re.compile(r"(?:sk-(?:ant|proj|live)-[A-Za-z0-9_-]{16,}|ghp_[A-Za-z0-9]{24,}|AIza[0-9A-Za-z_-]{35})"), "API secret token"),
    (re.compile(r"(?:C:\\Users\\|/Users/|/home/)(?!alex\b|example\b|user\b)[A-Za-z0-9._-]+\\", re.I), "raw local user profile path"),
]
RETRO_LEAK_RX = re.compile(r"\[(?:RETRO-ARCH|SCENARIO)\]|provenance\s*=\s*['\"](?:retro-arch|scenario)['\"]", re.I)


def now_iso() -> str:
    return dt.datetime.now().astimezone().isoformat(timespec="seconds")


def inbox_paths(inbox_root: Path | None = None, peer_from: str = "agent-b", peer_to: str = "agent-a") -> dict[str, Path]:
    base = Path(inbox_root) if inbox_root else DEFAULT_INBOX_ROOT
    return {
        "base": base,
        "outbox": base / "outbox",
        "outbound": base / peer_to,
        "inbound": base / peer_from,
    }


def validate_envelope(env_type: str, ids: list[str], body: str) -> list[str]:
    """Enforce envelope type, <domain>:<id> namespacing, PII hygiene & [RETRO-ARCH] isolation."""
    errors: list[str] = []
    if env_type not in VALID_TYPES:
        errors.append(f"Invalid envelope type '{env_type}'; expected one of {VALID_TYPES}")
    if not ids:
        errors.append("Envelope must carry at least one namespaced ID (e.g. 'core:O-12' or 'neon:LAB-01')")
    for item_id in ids:
        if not ID_NAMESPACE_RX.match(item_id.strip()):
            errors.append(f"Unnamespaced ID '{item_id}' — must use '<domain>:<id>' format")
    for rx, label in PII_GUARD_RX:
        if rx.search(body or ""):
            errors.append(f"PII/secret guard triggered ({label})")
    if env_type == "fact-update" and RETRO_LEAK_RX.search(body or ""):
        errors.append("Hard boundary violation: fact-update envelope must NEVER carry [RETRO-ARCH] or [SCENARIO] claims")
    return errors


def _parse_frontmatter(text: str) -> dict[str, str]:
    meta: dict[str, str] = {}
    if not text.startswith("---"):
        return meta
    parts = text.split("---", 2)
    if len(parts) < 3:
        return meta
    for ln in parts[1].splitlines():
        if ":" in ln:
            k, v = ln.split(":", 1)
            meta[k.strip()] = v.strip().strip('"').strip("'")
    return meta


def draft_envelope(
    env_type: str,
    slug: str,
    title: str,
    body: str,
    ids: list[str],
    inbox_root: Path | None = None,
    peer_from: str = "agent-b",
    peer_to: str = "agent-a",
) -> Path:
    errs = validate_envelope(env_type, ids, body)
    if errs:
        raise ValueError("Envelope validation failed:\n  - " + "\n  - ".join(errs))

    paths = inbox_paths(inbox_root, peer_from=peer_from, peer_to=peer_to)
    paths["outbox"].mkdir(parents=True, exist_ok=True)
    today = dt.date.today().isoformat()
    safe_slug = re.sub(r"[^a-z0-9-]+", "-", slug.lower()).strip("-")[:56] or "update"
    fname = f"{today}-{peer_from}-to-{peer_to}-{env_type}-{safe_slug}.md"
    env_id = f"{peer_from}:{fname[:-3]}"
    ids_yaml = "[" + ", ".join(f'"{i}"' for i in ids) + "]"

    content = (
        f"---\n"
        f'envelope_id: "{env_id}"\n'
        f'from: "{peer_from}"\n'
        f'to: "{peer_to}"\n'
        f'type: "{env_type}"\n'
        f'status: "staged"\n'
        f'created_at: "{now_iso()}"\n'
        f"ids: {ids_yaml}\n"
        f"---\n\n"
        f"# {title}\n\n"
        f"{body.strip()}\n"
    )
    target = paths["outbox"] / fname
    target.write_text(content, encoding="utf-8")
    return target


def push_staged(
    inbox_root: Path | None = None,
    peer_from: str = "agent-b",
    peer_to: str = "agent-a",
    dry_run: bool = False,
    force: bool = False,
) -> dict:
    paths = inbox_paths(inbox_root, peer_from=peer_from, peer_to=peer_to)
    files = sorted(paths["outbox"].glob("*.md")) if paths["outbox"].exists() else []
    pushed, skipped, errors = [], [], []
    if not dry_run:
        paths["outbound"].mkdir(parents=True, exist_ok=True)
    for f in files:
        txt = f.read_text(encoding="utf-8", errors="replace")
        meta = _parse_frontmatter(txt)
        env_type = meta.get("type", "")
        raw_ids = meta.get("ids", "[]").strip("[]")
        ids = [x.strip().strip('"').strip("'") for x in raw_ids.split(",") if x.strip()]
        v_errs = validate_envelope(env_type, ids, txt)
        if v_errs:
            errors.append(f"{f.name}: {'; '.join(v_errs)}")
            continue
        dest = paths["outbound"] / f.name
        proc = paths["outbound"] / "processed" / f.name
        if (dest.exists() or proc.exists()) and not force:
            skipped.append(f.name)
            continue
        if not dry_run:
            updated = txt.replace('status: "staged"', 'status: "pushed"', 1)
            dest.write_text(updated, encoding="utf-8")
            f.write_text(updated, encoding="utf-8")
        pushed.append(f.name)
    return {"outbox": str(paths["outbox"]), "dest": str(paths["outbound"]), "pushed": pushed, "skipped": skipped, "errors": errors, "dry_run": dry_run}


def pull_inbound(inbox_root: Path | None = None, peer_from: str = "agent-b", peer_to: str = "agent-a") -> dict:
    paths = inbox_paths(inbox_root, peer_from=peer_from, peer_to=peer_to)
    in_dir = paths["inbound"]
    pending = []
    processed = len(list((in_dir / "processed").glob("*.md"))) if (in_dir / "processed").exists() else 0
    if in_dir.exists():
        for f in sorted(in_dir.glob("*.md")):
            txt = f.read_text(encoding="utf-8", errors="replace")
            meta = _parse_frontmatter(txt)
            title = next((ln.lstrip("# ").strip() for ln in txt.splitlines() if ln.startswith("# ")), f.stem)
            pending.append({"filename": f.name, "type": meta.get("type", "unknown"), "title": title, "ids": meta.get("ids", "")})
    return {"inbound": str(in_dir), "pending": pending, "processed": processed}


def archive_inbound(filename: str, inbox_root: Path | None = None, peer_from: str = "agent-b", peer_to: str = "agent-a") -> Path:
    paths = inbox_paths(inbox_root, peer_from=peer_from, peer_to=peer_to)
    src = paths["inbound"] / filename
    if not src.exists():
        raise FileNotFoundError(f"Inbound envelope not found: {src}")
    proc = paths["inbound"] / "processed"
    proc.mkdir(parents=True, exist_ok=True)
    dst = proc / filename
    shutil.move(str(src), str(dst))
    return dst


def graduate_lab(
    lab_id: str,
    commit_sha: str,
    repo_url: str = "",
    skills: list[str] | None = None,
    closes_debt: list[str] | None = None,
    summary: str = "",
    inbox_root: Path | None = None,
) -> Path:
    if not commit_sha.strip():
        raise ValueError("commit_sha is required to graduate a Twin Lab or portfolio project")
    sk = ", ".join(skills or []) or "(specify unlocked skills)"
    dt_ids = ", ".join(closes_debt or []) or "None"
    body = (
        f"Runnable Twin Lab / portfolio project verified and ready for `[LAB]` promotion.\n\n"
        f"- **Lab / Repo ID:** `lab:{lab_id}`\n"
        f"- **Repository URL:** `{repo_url or '(push to GitHub before public linking)'}`\n"
        f"- **Verified Commit SHA:** `{commit_sha}`\n"
        f"- **Skills Unlocked:** {sk}\n"
        f"- **Closes Divergence Rows:** {dt_ids}\n"
        f"- **Evidence Summary:** {summary or 'Tests passing and committed locally/remotely.'}\n"
    )
    ids = [f"lab:{lab_id}"] + [f"debt:{d}" for d in (closes_debt or [])]
    return draft_envelope("lab-graduated", f"lab-{lab_id}", f"Lab Graduated: {lab_id} ({commit_sha[:8]})", body, ids=ids, inbox_root=inbox_root)


def status_summary(inbox_root: Path | None = None, peer_from: str = "agent-b", peer_to: str = "agent-a") -> dict:
    paths = inbox_paths(inbox_root, peer_from=peer_from, peer_to=peer_to)
    staged = sorted(p.name for p in paths["outbox"].glob("*.md")) if paths["outbox"].exists() else []
    outbound = sorted(p.name for p in paths["outbound"].glob("*.md")) if paths["outbound"].exists() else []
    inbound = sorted(p.name for p in paths["inbound"].glob("*.md")) if paths["inbound"].exists() else []
    return {
        "outbox_dir": str(paths["outbox"]),
        "outbound_dir": str(paths["outbound"]),
        "inbound_dir": str(paths["inbound"]),
        "staged": staged,
        "outbound": outbound,
        "inbound": inbound,
    }


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Optional Dual-Agent Sync Bridge (Claude <-> Gemini)")
    ap.add_argument("--inbox-root", type=Path, default=None, help="Override local sync-inbox root folder")
    ap.add_argument("--from-agent", default="agent-b")
    ap.add_argument("--to-agent", default="agent-a")
    ap.add_argument("--json", action="store_true")
    sub = ap.add_subparsers(dest="cmd", required=True)

    sub.add_parser("status")
    p_dr = sub.add_parser("draft")
    p_dr.add_argument("--type", required=True, choices=list(VALID_TYPES))
    p_dr.add_argument("--slug", required=True)
    p_dr.add_argument("--title", required=True)
    p_dr.add_argument("--ids", required=True, help="Comma-separated <domain>:<id> list")
    p_dr.add_argument("--body", required=True)

    p_pu = sub.add_parser("push")
    p_pu.add_argument("--dry-run", action="store_true")
    p_pu.add_argument("--force", action="store_true")

    sub.add_parser("pull")
    p_ar = sub.add_parser("archive")
    p_ar.add_argument("--file", required=True)

    p_gl = sub.add_parser("graduate-lab")
    p_gl.add_argument("--lab", required=True)
    p_gl.add_argument("--commit", required=True)
    p_gl.add_argument("--repo-url", default="")
    p_gl.add_argument("--skills", default="")
    p_gl.add_argument("--closes-debt", default="")
    p_gl.add_argument("--summary", default="")

    args = ap.parse_args(argv)
    if args.cmd == "status":
        res = status_summary(args.inbox_root, args.from_agent, args.to_agent)
    elif args.cmd == "draft":
        ids = [x.strip() for x in args.ids.split(",") if x.strip()]
        p = draft_envelope(args.type, args.slug, args.title, args.body, ids, args.inbox_root, args.from_agent, args.to_agent)
        res = {"staged": str(p)}
    elif args.cmd == "push":
        res = push_staged(args.inbox_root, args.from_agent, args.to_agent, dry_run=args.dry_run, force=args.force)
    elif args.cmd == "pull":
        res = pull_inbound(args.inbox_root, args.from_agent, args.to_agent)
    elif args.cmd == "archive":
        p = archive_inbound(args.file, args.inbox_root, args.from_agent, args.to_agent)
        res = {"archived": str(p)}
    elif args.cmd == "graduate-lab":
        sk = [x.strip() for x in args.skills.split(",") if x.strip()]
        cd = [x.strip() for x in args.closes_debt.split(",") if x.strip()]
        p = graduate_lab(args.lab, args.commit, args.repo_url, sk, cd, args.summary, args.inbox_root)
        res = {"staged": str(p)}
    else:
        return 2

    if args.json:
        print(json.dumps(res, indent=2))
    else:
        print(json.dumps(res, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
