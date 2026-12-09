#!/usr/bin/env python3
"""Native Offline System Atlas, Loose-End Linter, AST Call Graph & Portfolio Git Telemetry.

Reads `framework/atlas-map.toml` and mechanically verifies that 100% of `tools/*.py`,
`.claude/skills/*`, and `.agents/skills/*` are wired into the workspace topology with
zero loose ends. Also builds an AST import call graph between local tools, discovers all
offline lesson decks, and inspects optional local Git portfolio repos (`09-dashboard/portfolio.toml`)
for uncommitted work or LAPTOP-ONLY (missing remote) backup alerts.

Usage:
  python tools/atlas.py --check                Verify 100% tool & skill wiring (exit 0/1)
  python tools/atlas.py --repos                Inspect optional 09-dashboard/portfolio.toml Git telemetry
  python tools/atlas.py --intent "<query>"     Search plain-language intents
  python tools/atlas.py --json                 Dump full Atlas topology + AST edges as JSON
"""
from __future__ import annotations

import argparse
import ast
import json
import subprocess
import tomllib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ATLAS_TOML = ROOT / "framework" / "atlas-map.toml"
PORTFOLIO_TOML = ROOT / "09-dashboard" / "portfolio.toml"
TOOLS_DIR = ROOT / "tools"
CLAUDE_SKILLS_DIR = ROOT / ".claude" / "skills"
AGENT_SKILLS_DIR = ROOT / ".agents" / "skills"
LESSONS_DIR = ROOT / "study" / "lessons"


def load_atlas_map(atlas_path: Path = ATLAS_TOML) -> dict:
    return tomllib.loads(atlas_path.read_text(encoding="utf-8"))


def discover_tools(tools_dir: Path = TOOLS_DIR) -> list[str]:
    if not tools_dir.exists():
        return []
    return sorted(p.name for p in tools_dir.glob("*.py") if not p.name.startswith("__"))


def discover_skills(skills_dir: Path) -> list[str]:
    if not skills_dir.exists():
        return []
    return sorted(p.name for p in skills_dir.iterdir() if p.is_dir() and not p.name.startswith("."))


def discover_decks(lessons_dir: Path = LESSONS_DIR) -> list[dict]:
    if not lessons_dir.exists():
        return []
    out = []
    for d in sorted(lessons_dir.iterdir()):
        if d.is_dir() and (d / "deck.js").exists():
            out.append({
                "slug": d.name,
                "source": str(d.relative_to(ROOT)).replace("\\", "/") + "/deck.js",
                "built_html": (d / "index.html").exists(),
            })
    return out


def build_ast_call_graph(tools_dir: Path = TOOLS_DIR) -> list[dict]:
    """Extract local tool-to-tool import edges via Python AST."""
    tool_names = {p.stem: p.name for p in tools_dir.glob("*.py") if not p.name.startswith("__")}
    edges: list[dict] = []
    for stem, fname in sorted(tool_names.items()):
        src = (tools_dir / fname).read_text(encoding="utf-8", errors="replace")
        try:
            tree = ast.parse(src, filename=fname)
        except SyntaxError:
            continue
        deps: set[str] = set()
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                for alias in node.names:
                    mod = alias.name.split(".")[0]
                    if mod in tool_names and mod != stem:
                        deps.add(tool_names[mod])
            elif isinstance(node, ast.ImportFrom) and node.module:
                mod = node.module.split(".")[0]
                if mod in tool_names and mod != stem:
                    deps.add(tool_names[mod])
        for dep in sorted(deps):
            edges.append({"from": fname, "to": dep})
    return edges


def check_atlas(atlas_path: Path = ATLAS_TOML) -> dict:
    """Verify 100% of tools/*.py and skills directories are wired in atlas-map.toml."""
    data = load_atlas_map(atlas_path)
    pillars = data.get("pillars", [])

    mapped_tools: list[str] = []
    mapped_claude: list[str] = []
    mapped_agents: list[str] = []
    for p in pillars:
        mapped_tools.extend(p.get("tools", []))
        mapped_claude.extend(p.get("claude_skills", []))
        mapped_agents.extend(p.get("agent_skills", []))

    actual_tools = set(discover_tools())
    actual_claude = set(discover_skills(CLAUDE_SKILLS_DIR))
    actual_agents = set(discover_skills(AGENT_SKILLS_DIR))

    unmapped_tools = sorted(actual_tools - set(mapped_tools))
    missing_tools = sorted(set(mapped_tools) - actual_tools)
    dup_tools = sorted({t for t in mapped_tools if mapped_tools.count(t) > 1})

    unmapped_claude = sorted(actual_claude - set(mapped_claude))
    missing_claude = sorted(set(mapped_claude) - actual_claude)

    unmapped_agents = sorted(actual_agents - set(mapped_agents))
    missing_agents = sorted(set(mapped_agents) - actual_agents)

    issues: list[str] = []
    if unmapped_tools:
        issues.append(f"Unmapped tools/*.py: {', '.join(unmapped_tools)}")
    if missing_tools:
        issues.append(f"Missing tools referenced in atlas-map.toml: {', '.join(missing_tools)}")
    if dup_tools:
        issues.append(f"Duplicate tools in atlas-map.toml: {', '.join(dup_tools)}")
    if unmapped_claude:
        issues.append(f"Unmapped .claude/skills/: {', '.join(unmapped_claude)}")
    if missing_claude:
        issues.append(f"Missing .claude/skills/ referenced in atlas-map.toml: {', '.join(missing_claude)}")
    if unmapped_agents:
        issues.append(f"Unmapped .agents/skills/: {', '.join(unmapped_agents)}")
    if missing_agents:
        issues.append(f"Missing .agents/skills/ referenced in atlas-map.toml: {', '.join(missing_agents)}")

    return {
        "ok": len(issues) == 0,
        "pillars": len(pillars),
        "tools_total": len(actual_tools),
        "claude_skills_total": len(actual_claude),
        "agent_skills_total": len(actual_agents),
        "decks_total": len(discover_decks()),
        "cascades_total": len(data.get("cascades", [])),
        "intents_total": len(data.get("intents", [])),
        "issues": issues,
    }


def _git(repo: Path, args: list[str]) -> tuple[int, str]:
    try:
        r = subprocess.run(
            ["git", "-C", str(repo), *args],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=5,
        )
        return r.returncode, r.stdout.strip()
    except Exception:
        return 1, ""


def inspect_portfolio_repos(portfolio_path: Path = PORTFOLIO_TOML) -> dict:
    """Inspect optional local Git repos listed in 09-dashboard/portfolio.toml."""
    if not portfolio_path.exists():
        return {
            "configured": False,
            "path": str(portfolio_path),
            "note": "Optional: copy templates/portfolio.example.toml to 09-dashboard/portfolio.toml to enable live Git backup & dirty-tree alerts.",
            "repos": [],
            "alerts": [],
        }
    data = tomllib.loads(portfolio_path.read_text(encoding="utf-8"))
    repos_out: list[dict] = []
    alerts: list[str] = []
    for entry in data.get("repos", []):
        name = str(entry.get("name", "unnamed"))
        raw_path = Path(str(entry.get("path", ""))).expanduser()
        if not raw_path.is_absolute():
            raw_path = (ROOT / raw_path).resolve()
        if not raw_path.exists():
            repos_out.append({"name": name, "path": str(raw_path), "exists": False, "status": "MISSING", "alerts": ["Path not found"]})
            alerts.append(f"{name}: path not found ({raw_path})")
            continue

        rc_g, _ = _git(raw_path, ["rev-parse", "--is-inside-work-tree"])
        if rc_g != 0:
            repos_out.append({"name": name, "path": str(raw_path), "exists": True, "is_git": False, "status": "NOT-GIT", "alerts": ["Not a Git repository"]})
            alerts.append(f"{name}: not initialized as a Git repo")
            continue

        _, branch = _git(raw_path, ["rev-parse", "--abbrev-ref", "HEAD"])
        _, porcelain = _git(raw_path, ["status", "--porcelain"])
        dirty_files = [ln for ln in porcelain.splitlines() if ln.strip()]
        _, remotes = _git(raw_path, ["remote"])
        has_remote = bool(remotes.strip())
        repo_alerts: list[str] = []
        if not has_remote:
            repo_alerts.append("LAPTOP-ONLY: no git remote configured (backup risk)")
            alerts.append(f"{name}: LAPTOP-ONLY (no remote backup)")
        if dirty_files:
            repo_alerts.append(f"{len(dirty_files)} uncommitted change(s)")
            alerts.append(f"{name}: {len(dirty_files)} uncommitted file(s)")
        _, last_commit = _git(raw_path, ["log", "-1", "--format=%h %cs %s"])

        repos_out.append({
            "name": name,
            "path": str(raw_path),
            "exists": True,
            "is_git": True,
            "branch": branch or "HEAD",
            "has_remote": has_remote,
            "dirty_count": len(dirty_files),
            "last_commit": last_commit,
            "status": "ALERT" if repo_alerts else "CLEAN",
            "alerts": repo_alerts,
            "tags": entry.get("tags", []),
        })
    return {
        "configured": True,
        "path": str(portfolio_path),
        "repos": repos_out,
        "alerts": alerts,
    }


def search_intents(query: str, atlas_path: Path = ATLAS_TOML) -> list[dict]:
    data = load_atlas_map(atlas_path)
    tokens = [t for t in query.lower().split() if len(t) >= 2]
    scored = []
    for item in data.get("intents", []):
        blob = (item.get("phrase", "") + " " + item.get("command", "") + " " + item.get("tool", "")).lower()
        hits = sum(1 for t in tokens if t in blob)
        if hits > 0 or not tokens:
            scored.append((hits, item))
    scored.sort(key=lambda x: -x[0])
    return [it for _, it in scored[:8]]


def full_snapshot(atlas_path: Path = ATLAS_TOML, portfolio_path: Path = PORTFOLIO_TOML) -> dict:
    data = load_atlas_map(atlas_path)
    return {
        "check": check_atlas(atlas_path),
        "pillars": data.get("pillars", []),
        "cascades": data.get("cascades", []),
        "intents": data.get("intents", []),
        "decks": discover_decks(),
        "ast_edges": build_ast_call_graph(),
        "portfolio": inspect_portfolio_repos(portfolio_path),
    }


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Native Offline System Atlas & Portfolio Git Telemetry")
    ap.add_argument("--check", action="store_true", help="Verify 100%% tool and skill wiring")
    ap.add_argument("--repos", action="store_true", help="Inspect optional 09-dashboard/portfolio.toml Git repos")
    ap.add_argument("--intent", default="", help="Search plain-language intents")
    ap.add_argument("--json", action="store_true", help="Emit complete Atlas JSON snapshot")
    ap.add_argument("--atlas", default=str(ATLAS_TOML))
    ap.add_argument("--portfolio", default=str(PORTFOLIO_TOML))
    args = ap.parse_args(argv)

    atlas_p = Path(args.atlas)
    port_p = Path(args.portfolio)

    if args.check:
        res = check_atlas(atlas_p)
        print(json.dumps(res, indent=2))
        return 0 if res["ok"] else 1
    if args.repos:
        print(json.dumps(inspect_portfolio_repos(port_p), indent=2))
        return 0
    if args.intent:
        print(json.dumps({"query": args.intent, "matches": search_intents(args.intent, atlas_p)}, indent=2))
        return 0
    if args.json:
        print(json.dumps(full_snapshot(atlas_p, port_p), indent=2))
        return 0

    res = check_atlas(atlas_p)
    print(json.dumps(res, indent=2))
    return 0 if res["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
