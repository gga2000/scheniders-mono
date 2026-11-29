"""Build the graphify code map into graphify-out/ (code only, no AI tokens).

Run from the repo root: python3 .claude/hooks/build-code-map.py
Called by .claude/hooks/session-start.sh in Claude Code cloud sessions.

Besides graphify's own code extraction it adds the links graphify cannot see:
app code reaches the database by name (`.from('orders')`, `.rpc('create_order_atomic')`),
so each table and database function gets one node ("table: orders",
"db function: create_order_atomic()") linked to the code that uses it and to every
SQL file that defines or changes it.
"""

from __future__ import annotations

import collections
import json
import re
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

from graphify.analyze import god_nodes, suggest_questions, surprising_connections
from graphify.build import build_from_json
from graphify.cluster import cluster, score_all
from graphify.detect import detect
from graphify.export import to_html, to_json
from graphify.extract import collect_files, extract
from graphify.report import generate

OUT = Path("graphify-out")
NEXT = OUT / ".next"

APPS = {
    "apps/platform": "Merchant app",
    "apps/admin": "Staff console",
    "apps/storefront": "Storefront",
    "packages/sections": "Sections",
    "packages/shared": "Shared",
    "packages/supabase": "Database",
    "packages/ui": "UI kit",
}
NOISE_DIRS = {
    "components", "lib", "app", "src", "hooks", "api", "(dashboard)", "migrations",
    "live-history", "tests", "types", "stories", "behaviour", "actions",
}
TABLE_CALL = re.compile(r"(?<!storage)\.from\(\s*['\"`]([a-z_][a-z0-9_]*)['\"`]")
RPC_CALL = re.compile(r"\.rpc\(\s*['\"`]([a-z_][a-z0-9_]*)['\"`]")


def rel(path: str) -> str:
    root = str(Path.cwd()) + "/"
    return path[len(root):] if path.startswith(root) else path


def line_of(loc: object) -> int:
    match = re.match(r"L(\d+)", str(loc or ""))
    return int(match.group(1)) if match else 0


def add_db_links(extraction: dict) -> tuple[int, int, int]:
    """Add table / database-function nodes and the edges that reach them."""
    nodes = extraction["nodes"]
    tables: dict[str, list[str]] = collections.defaultdict(list)
    functions: dict[str, list[str]] = collections.defaultdict(list)
    by_file: dict[str, list[dict]] = collections.defaultdict(list)
    for node in nodes:
        source = rel(node.get("source_file") or "")
        label = node.get("label") or ""
        if source.endswith(".sql") and label.startswith("public."):
            name = label[len("public."):]
            (functions if name.endswith("()") else tables)[name.rstrip("()")].append(node["id"])
        elif source.endswith((".ts", ".tsx")):
            by_file[source].append(node)

    new_nodes: list[dict] = []
    edges: list[dict] = []

    def hub(kind: str, name: str, members: list[str]) -> str:
        hub_id = f"db_{kind}_{name}"
        label = f"table: {name}" if kind == "table" else f"db function: {name}()"
        new_nodes.append({"id": hub_id, "label": label, "file_type": "code", "source_file": "", "source_location": None})
        for member in members:
            edges.append({"source": hub_id, "target": member, "relation": "defined_or_changed_in",
                          "confidence": "EXTRACTED", "confidence_score": 1.0, "source_file": "", "weight": 1.0})
        return hub_id

    table_hub = {name: hub("table", name, ids) for name, ids in tables.items()}
    function_hub = {name: hub("fn", name, ids) for name, ids in functions.items()}

    code_files = subprocess.run(["git", "ls-files", "*.ts", "*.tsx"], capture_output=True, text=True, check=True).stdout.split()
    linked = unmatched = 0
    for path in code_files:
        if ".test." in path or "/stories/" in path:
            continue
        text = Path(path).read_text(encoding="utf-8", errors="ignore")
        if ".from(" not in text and ".rpc(" not in text:
            continue
        symbols = sorted(
            (n for n in by_file.get(path, []) if (n.get("label") or "").endswith("()")),
            key=lambda n: line_of(n.get("source_location")),
        )
        file_node = next((n for n in by_file.get(path, []) if n.get("label") == Path(path).name), None)
        seen: set[tuple[str, str]] = set()
        for pattern, hubs, relation in ((TABLE_CALL, table_hub, "uses"), (RPC_CALL, function_hub, "calls")):
            for match in pattern.finditer(text):
                target = hubs.get(match.group(1))
                if target is None:
                    unmatched += 1
                    continue
                line = text.count("\n", 0, match.start()) + 1
                owner = file_node
                for symbol in symbols:
                    if line_of(symbol.get("source_location")) <= line:
                        owner = symbol
                    else:
                        break
                if owner is None or (owner["id"], target) in seen:
                    continue
                seen.add((owner["id"], target))
                edges.append({"source": owner["id"], "target": target, "relation": relation,
                              "confidence": "INFERRED", "confidence_score": 0.9,
                              "source_file": path, "source_location": f"L{line}", "weight": 1.0})
                linked += 1

    nodes.extend(new_nodes)
    extraction["edges"].extend(edges)
    return len(table_hub) + len(function_hub), linked, unmatched


def nice(text: str) -> str:
    text = re.sub(r"\.(test|stories|client|server|fixture)?\.?(tsx?|sql|mjs|json|css)$", "", text)
    text = re.sub(r"^\d{8,14}_", "", text).replace("_", " ").replace("-", " ").strip("[]()")
    return " ".join(word.capitalize() for word in text.split())[:34]


def label_communities(communities: dict[int, list[str]], node_data: dict[str, dict]) -> dict[int, str]:
    """Name each group after the app and folder most of its nodes come from."""
    labels: dict[int, str] = {}
    for cid, members in communities.items():
        folders: collections.Counter[str] = collections.Counter()
        apps: collections.Counter[str] = collections.Counter()
        db_hubs = [node_data[m]["label"] for m in members if m.startswith("db_")]
        for member in members:
            parts = rel(node_data.get(member, {}).get("source_file") or "").split("/")
            if parts == [""]:
                continue
            apps[APPS.get("/".join(parts[:2]), parts[0])] += 1
            tail = [p for p in parts[2:] if p not in NOISE_DIRS and not p.startswith(("[", "("))]
            folders[tail[-2] if len(tail) > 1 else (tail[0] if tail else parts[-1])] += 1
        if not folders:
            labels[cid] = db_hubs[0] if db_hubs else nice(node_data.get(members[0], {}).get("label", "misc"))
            continue
        labels[cid] = f"{apps.most_common(1)[0][0]}: {nice(folders.most_common(1)[0][0])}"
    counts = collections.Counter(labels.values())
    seen: collections.Counter[str] = collections.Counter()
    for cid in sorted(labels):
        name = labels[cid]
        if counts[name] > 1:
            seen[name] += 1
            if seen[name] > 1:
                labels[cid] = f"{name} {seen[name]}"
    return labels


def main() -> int:
    head = subprocess.run(["git", "rev-parse", "--short", "HEAD"], capture_output=True, text=True, check=True).stdout.strip()
    started = datetime.now(timezone.utc)
    if NEXT.exists():
        shutil.rmtree(NEXT)
    NEXT.mkdir(parents=True)

    detection = detect(Path("."))
    code_files: list[Path] = []
    for entry in detection["files"].get("code", []):
        code_files.extend(collect_files(Path(entry)) if Path(entry).is_dir() else [Path(entry)])
    extraction = extract(code_files)
    hubs, db_edges, unmatched = add_db_links(extraction)

    graph = build_from_json(extraction)
    if graph.number_of_nodes() == 0:
        print("ERROR: empty graph", file=sys.stderr)
        return 1
    communities = cluster(graph)
    cohesion = score_all(graph, communities)
    labels = label_communities(communities, dict(graph.nodes(data=True)))
    questions = suggest_questions(graph, communities, labels)
    report = generate(
        graph, communities, cohesion, labels, god_nodes(graph), surprising_connections(graph, communities),
        detection, {"input": 0, "output": 0}, ".", suggested_questions=questions,
    )
    header = (
        f"> Built {started:%Y-%m-%d %H:%M} UTC at commit {head} by .claude/hooks/build-code-map.py "
        f"(code only, no AI). Database links: {hubs} table/function nodes, {db_edges} code-to-database edges "
        f"({unmatched} names not found in SQL, e.g. views or storage).\n\n"
    )
    (NEXT / "GRAPH_REPORT.md").write_text(header + report)
    to_json(graph, communities, str(NEXT / "graph.json"))
    to_html(graph, communities, str(NEXT / "graph.html"), community_labels=labels, node_limit=5000)
    (NEXT / "labels.json").write_text(json.dumps({str(k): v for k, v in labels.items()}))

    for item in NEXT.iterdir():
        item.replace(OUT / item.name)
    NEXT.rmdir()
    (OUT / ".built-head").write_text(subprocess.run(["git", "rev-parse", "HEAD"], capture_output=True, text=True, check=True).stdout)
    print(f"code map: {graph.number_of_nodes()} nodes, {graph.number_of_edges()} edges, "
          f"{len(communities)} groups, {db_edges} db links, {(datetime.now(timezone.utc) - started).seconds}s")
    return 0


if __name__ == "__main__":
    sys.exit(main())
