#!/usr/bin/env python3
"""Approach graph: the candidate's real work in the middle, other people's approaches around it.

Reads 06-interview-prep/approach-graph.toml (personal; start from templates/approach-graph.example.toml). Centre nodes are evidence-inventory items (the candidate's work);
outer nodes are approaches from talks and papers, concepts, and the candidate's unbuilt ideas. Edges say how each
outer node relates to that work (same_problem, same_solution, alternative, extends), and drills are generated from them.

    python tools/approach_graph.py check             invariants (framework/brain.md section 6); stale edges are warnings
    python tools/approach_graph.py show <id> [...]   neighbours and drills for one or more nodes
    python tools/approach_graph.py coverage          confirmed work items with no outer nodes yet
    python tools/approach_graph.py write             writes 06-interview-prep/approach-graph.md
    python tools/approach_graph.py cypher            Cypher to load the graph into Neo4j (the graph lab)

The design (node and edge types, claim levels, operations) is in framework/brain.md.
"""

import argparse
import re
import sys
import tomllib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GRAPH = ROOT / "06-interview-prep" / "approach-graph.toml"
OUT = ROOT / "06-interview-prep" / "approach-graph.md"
INVENTORY = ROOT / "01-career-facts" / "evidence-inventory.toml"
LEDGER = ROOT / "01-career-facts" / "fact-ledger.md"

KINDS = {"mine", "approach", "concept", "idea"}
IDEA_STATUS = {"idea", "lab", "built"}
WORK_KINDS = {"work", "project", "story"}
TYPES = {
    "same_problem": "different solution, same problem",
    "same_solution": "same solution, different problem",
    "alternative": "different design choice",
    "extends": "what more could be done",
}
QUESTION = {
    "same_problem": "{t} solves the same problem another way. Why did you build yours the way you did, and when would theirs be the better choice?",
    "same_solution": "Where else does the pattern behind {m} apply? {t} uses it for a different problem.",
    "alternative": "What's the trade-off between your design and {t}?",
    "extends": "Looking back at {m}, what would you do differently or add next?",
}


def load():
    for p in (GRAPH, INVENTORY):
        if not p.is_file():
            sys.exit(f"no {p.relative_to(ROOT)}; see framework/brain.md (templates/ has examples)")
    graph = tomllib.loads(GRAPH.read_text(encoding="utf-8"))
    inv = {i["id"]: i for i in tomllib.loads(INVENTORY.read_text(encoding="utf-8"))["item"]}
    nodes = {n["id"]: dict(n) for n in graph.get("node", [])}
    sources = {s["id"]: s for s in graph.get("source", [])}
    for n in nodes.values():
        if n["kind"] == "mine" and n["id"] in inv:
            item = inv[n["id"]]
            n.setdefault("title", item["title"])
            n["status"] = item.get("status", "")
            n["inv_note"] = item.get("note", "")
    return nodes, graph.get("edge", []), sources, inv


def ledger_ids():
    """F-### -> status (open, provisional, confirmed, superseded) from the fact headings."""
    text = LEDGER.read_text(encoding="utf-8") if LEDGER.exists() else ""
    ids = {}
    for m in re.finditer(r"^### (F-\d+)[^\n]*\n(?:(?!^### )[\s\S])*?- \*\*Status:\*\* `?(\w+)", text, re.M):
        ids[m.group(1)] = m.group(2)
    return ids


def warnings(nodes, edges):
    ids = ledger_ids()
    out = []
    for e in edges:
        for r in e.get("refs", []):
            st = ids.get(r)
            if st == "superseded":
                out.append(f"{e['from']} -> {e['to']}: relies on {r}, now superseded; reread mine/say/hindsight")
            elif st == "open":
                out.append(f"{e['from']} -> {e['to']}: relies on {r}, still open; confirm before saying it as fact")
    return out


def problems(nodes, edges, sources, inv):
    out = []
    ids = ledger_ids()
    for e in edges:
        for r in e.get("refs", []):
            if r not in ids:
                out.append(f"{e.get('from')} -> {e.get('to')}: ref {r} not found in fact-ledger.md")
    for n in nodes.values():
        if n.get("kind") == "idea":
            st = n.get("status", "idea")
            if st not in IDEA_STATUS:
                out.append(f"{n['id']}: idea status {st!r} not one of {sorted(IDEA_STATUS)}")
            if st == "built" and n.get("became") not in inv:
                out.append(f"{n['id']}: built, but 'became' doesn't name an inventory item")
    for n in nodes.values():
        if n.get("kind") not in KINDS:
            out.append(f"{n['id']}: unknown kind {n.get('kind')!r}")
        if n.get("kind") == "mine" and n["id"] not in inv:
            out.append(f"{n['id']}: mine node is not in evidence-inventory.toml")
        if n.get("kind") == "approach" and n.get("source") not in sources:
            out.append(f"{n['id']}: source {n.get('source')!r} not defined")
        if n.get("kind") == "mine" and n.get("status") == "practice":
            out.append(f"{n['id']}: a practice item is someone else's scenario, not the candidate's work")
    for e in edges:
        tag = f"{e.get('from')} -> {e.get('to')}"
        if e.get("type") not in TYPES:
            out.append(f"{tag}: unknown type {e.get('type')!r}")
        for end in ("from", "to"):
            if e.get(end) not in nodes:
                out.append(f"{tag}: {end} node not defined")
        if nodes.get(e.get("to"), {}).get("kind") != "mine":
            out.append(f"{tag}: 'to' must be a work node")
        if nodes.get(e.get("from"), {}).get("kind") == "mine":
            out.append(f"{tag}: 'from' must be an outer node")
    linked = {e["from"] for e in edges} | {e["to"] for e in edges}
    for n in nodes.values():
        if n["id"] not in linked:
            out.append(f"{n['id']}: not connected to anything")
    return out


def drill(e, nodes):
    src, dst = nodes[e["from"]], nodes[e["to"]]
    q = e.get("scenario") or QUESTION[e["type"]].format(t=src.get("title", src["id"]), m=dst.get("title", dst["id"]))
    lines = [f"- **Q:** {q}"]
    if e.get("say"):
        lines.append(f"  - **Say:** {e['say']}")
    if e.get("hindsight"):
        lines.append(f"  - **In hindsight (say 'I would'):** {e['hindsight']}")
    if e.get("caution"):
        lines.append(f"  - **Careful:** {e['caution']}")
    if e.get("ask"):
        lines.append(f"  - **Open, answer first:** {e['ask']}")
    return lines


def mermaid(anchor, edges, nodes):
    def label(n):
        return (n.get("title", n["id"])).replace('"', "'")
    mid = lambda i: i.replace("-", "_")
    lines = ["```mermaid", "flowchart LR", f'  {mid(anchor)}["{label(nodes[anchor])}"]:::mine']
    for e in edges:
        f = nodes[e["from"]]
        lines.append(f'  {mid(f["id"])}["{label(f)}"]:::{f["kind"]} -- "{e["type"]}" --> {mid(anchor)}')
    lines += [
        "  classDef mine fill:#1f6feb,color:#fff,stroke:#1f6feb",
        "  classDef approach fill:#eef,stroke:#88a",
        "  classDef concept fill:#efe,stroke:#8a8",
        "  classDef idea fill:#ffe,stroke:#aa8,stroke-dasharray: 4 3",
        "```",
    ]
    return lines


def section(anchor, nodes, edges, sources):
    n = nodes[anchor]
    mine_edges = [e for e in edges if e["to"] == anchor]
    out = [f"## {anchor}: {n.get('title', '')}", ""]
    if n.get("status") and n["status"] != "confirmed":
        out += [f"Status in the inventory: **{n['status']}**. {n.get('inv_note', '')}", ""]
    out += mermaid(anchor, mine_edges, nodes) + [""]
    out += ["| Outer node | Relation | Candidate's side | Theirs | What differs |", "| --- | --- | --- | --- | --- |"]
    for e in mine_edges:
        f = nodes[e["from"]]
        where = f" ({f['source']} {f['at']})" if f.get("at") else ""
        cell = lambda s: (s or "").replace("|", "/")
        out.append(f"| {f['id']}: {cell(f.get('title'))}{where} | {TYPES[e['type']]} | {cell(e.get('mine'))} | {cell(e.get('theirs'))} | {cell(e.get('differs'))} |")
    out += ["", "**Drills**", ""]
    for e in mine_edges:
        out += drill(e, nodes)
    return out + [""]


def cmd_write(nodes, edges, sources):
    anchors = [i for i, n in nodes.items() if n["kind"] == "mine"]
    anchors.sort(key=lambda a: -sum(e["to"] == a for e in edges))
    out = [
        "# Approach graph",
        "",
        "Generated by `python tools/approach_graph.py write` from `approach-graph.toml`. Don't edit by hand.",
        "",
        "The candidate's work is at the centre of each diagram (blue). Around it: other people's approaches, concepts and unbuilt ideas (dashed). "
        "Only the blue node is the candidate's; everything said from a hindsight line or an idea is 'I would', never 'I did'.",
        "",
        "## Sources",
        "",
    ]
    for s in sources.values():
        if s["id"] == "SRC-OWN":
            continue
        flag = "" if s.get("verified") else " **Not verified:** " + s.get("note", "")
        out.append(f"- {s['id']}: [{s['title']}]({s['url']}). Read via: {s.get('read', '')}.{flag}")
    asks = [e for e in edges if e.get("ask")]
    if asks:
        out += ["", "## Open questions about the candidate's own work", ""]
        out += [f"- {e['to']} (from {e['from']}): {e['ask']}" for e in asks]
    out.append("")
    for a in anchors:
        out += section(a, nodes, edges, sources)
    ideas = [n for n in nodes.values() if n["kind"] == "idea"]
    if ideas:
        out += ["## Ideas to build", ""]
        out += [f"- **{n['id']}** ({n.get('status', 'idea')}): {n['title']}. {n['what']}" for n in ideas]
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text("\n".join(out) + "\n", encoding="utf-8")
    print(f"wrote {OUT.relative_to(ROOT)}: {len(anchors)} work nodes, {len(nodes) - len(anchors)} outer nodes, {len(edges)} edges")


def cmd_coverage(nodes, edges, inv):
    linked = {e["to"] for e in edges}
    rows = [i for i in inv.values()
            if i.get("status") == "confirmed" and i.get("kind") in WORK_KINDS and i["id"] not in linked]
    print(f"{len(rows)} confirmed work items with no outer nodes (add a source for any an interview leans on):")
    for i in rows:
        print(f"  {i['id']:<22} {i['title']}")


def cmd_show(node_id, nodes, edges, sources):
    if node_id not in nodes:
        sys.exit(f"unknown node {node_id} (work items join the graph once an outer node links to them)")
    n = nodes[node_id]
    if n["kind"] == "mine":
        print("\n".join(section(node_id, nodes, edges, sources)))
        return
    print(f"{n['id']} ({n['kind']}): {n.get('title')}\n{n.get('what', '')}\n")
    for e in edges:
        if e["from"] == node_id:
            print(f"-> {e['to']} [{TYPES[e['type']]}]")
            print("\n".join(drill(e, nodes)) + "\n")


def cmd_cypher(nodes, edges, sources):
    q = lambda s: (s or "").replace("\\", "\\\\").replace("'", "\\'")
    for s in sources.values():
        print(f"MERGE (s:Source {{id:'{q(s['id'])}'}}) SET s.title='{q(s['title'])}', s.url='{q(s.get('url'))}', s.verified={str(bool(s.get('verified'))).lower()};")
    for n in nodes.values():
        label = {"mine": "Work", "approach": "Approach", "concept": "Concept", "idea": "Idea"}[n["kind"]]
        print(f"MERGE (n:{label} {{id:'{q(n['id'])}'}}) SET n.title='{q(n.get('title'))}', n.what='{q(n.get('what'))}';")
        if n.get("source"):
            print(f"MATCH (n {{id:'{q(n['id'])}'}}), (s:Source {{id:'{q(n['source'])}'}}) MERGE (n)-[:FROM {{at:'{q(n.get('at'))}'}}]->(s);")
    for e in edges:
        props = ", ".join(f"{k}:'{q(e[k])}'" for k in ("mine", "theirs", "differs", "hindsight", "say") if e.get(k))
        print(f"MATCH (a {{id:'{q(e['from'])}'}}), (b {{id:'{q(e['to'])}'}}) MERGE (a)-[:{e['type'].upper()} {{{props}}}]->(b);")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    for name in ("check", "write", "cypher", "coverage"):
        sub.add_parser(name)
    s = sub.add_parser("show")
    s.add_argument("ids", nargs="+")
    args = p.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")
    nodes, edges, sources, inv = load()
    errs = problems(nodes, edges, sources, inv)
    if args.cmd == "check" or errs:
        for e in errs:
            print("FAIL", e)
        if errs:
            sys.exit(1)
        for w in warnings(nodes, edges):
            print("WARN", w)
        print(f"ok: {sum(n['kind'] == 'mine' for n in nodes.values())} work nodes, {len(nodes)} nodes, {len(edges)} edges")
        return
    if args.cmd == "show":
        for i in args.ids:
            cmd_show(i, nodes, edges, sources)
        return
    {"write": lambda: cmd_write(nodes, edges, sources),
     "cypher": lambda: cmd_cypher(nodes, edges, sources),
     "coverage": lambda: cmd_coverage(nodes, edges, inv)}[args.cmd]()


if __name__ == "__main__":
    main()
