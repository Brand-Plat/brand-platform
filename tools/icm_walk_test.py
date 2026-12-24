"""ICM (Interpretable Context Methodology) walk-test, token-budget, and step-gate tool.

Implements two lightweight ICM invariants for AI-agent workflows:
1. Walk Test & 8k-Token Context Budget over AGENTS.md and
   docs/process/context-routing-manifest.yaml (links resolve, no docs/context/
   unconditional loads, per-bundle token estimate vs. 8,000-token target).
2. Step-level `check.md` gate (`pass` / `fail: <why>`) to halt error
   amplification between sequential agent steps.

Usage:
    python3 -I tools/icm_walk_test.py [--max-tokens 8000] [--strict-budget]
    python3 -I tools/icm_walk_test.py --check-gate <step_dir>
    python3 -I tools/icm_walk_test.py --write-gate <step_dir> --status pass --reason "Verified" [--task T0-001]
"""

from __future__ import annotations

import argparse
import datetime as dt
import math
import pathlib
import re
import sys
from typing import Any

import yaml

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from build_views import VIEWS  # noqa: E402  built on each checkout, never committed (factory/decisions/FD-010.md item 2)

ROOT = pathlib.Path(__file__).resolve().parent.parent
MANIFEST_PATH = pathlib.Path("docs/process/context-routing-manifest.yaml")
AGENTS_PATH = pathlib.Path("AGENTS.md")
ROUTING_GUIDE_PATH = pathlib.Path("docs/process/context-routing.md")

MD_LINK_RE = re.compile(r"\[[^\]]+\]\(([^)#\s]+)(?:#[^)\s]*)?\)")
DEFAULT_MAX_TOKENS = 8000


def estimate_tokens(text: str) -> int:
    """Deterministic ~4 chars/token heuristic for budget checks without external tokenizers."""
    return math.ceil(len(text) / 4)


def check_markdown_links(root: pathlib.Path, rel_file: pathlib.Path) -> list[str]:
    """Verify relative markdown links in rel_file resolve on disk."""
    full = root / rel_file
    if not full.is_file():
        return [f"Missing file for link check: {rel_file.as_posix()}"]
    errors: list[str] = []
    text = full.read_text(encoding="utf-8")
    for match in MD_LINK_RE.finditer(text):
        target = match.group(1)
        if target.startswith(("http://", "https://", "mailto:")):
            continue
        if "<" in target or ">" in target:
            continue
        resolved = (full.parent / target).resolve()
        if not resolved.exists() and not any(resolved == (root / v).resolve() for v in VIEWS):
            errors.append(f"{rel_file.as_posix()}: broken link '{target}'")
    return errors


def _measure_bundle(root: pathlib.Path, paths: list[str]) -> tuple[int, list[str]]:
    total_tokens = 0
    errors: list[str] = []
    seen: set[str] = set()
    for raw in paths:
        norm = raw.replace("\\", "/")
        if norm in seen:
            continue
        seen.add(norm)
        if norm.startswith("docs/context/"):
            errors.append(f"Bundle includes forbidden historical path: {norm}")
            continue
        if "<module>" in norm:
            continue
        target = root / norm
        if not target.exists() and norm not in VIEWS:
            errors.append(f"Bundle references missing path: {norm}")
            continue
        if target.is_file():
            total_tokens += estimate_tokens(target.read_text(encoding="utf-8"))
    return total_tokens, errors


def _check_lookup(root: pathlib.Path, spec: dict) -> list[str]:
    """Lookup documents are searched by id or heading when needed, never read whole, so they do not count
    towards the budget; they must still exist."""
    def present(p):
        # a task's own file, docs/product/tasks/<task>.yaml, is named by the task the agent works on (FD-013)
        if "<task>" in p:
            return (root / p).parent.is_dir()
        return (root / p).is_file() or p in VIEWS
    return [f"Lookup document missing: {p}" for p in (spec.get("lookup_documents") or []) if not present(p)]


def run_walk_test(
    root: pathlib.Path,
    max_tokens: int = DEFAULT_MAX_TOKENS,
    strict_budget: bool = False,
) -> tuple[list[str], list[str], dict[str, int]]:
    """Run ICM walk test over AGENTS.md and context-routing-manifest.yaml."""
    errors: list[str] = []
    warnings: list[str] = []
    bundle_tokens: dict[str, int] = {}

    agents_file = root / AGENTS_PATH
    if not agents_file.is_file():
        errors.append("Missing root AGENTS.md")
    else:
        lines = agents_file.read_text(encoding="utf-8").splitlines()
        if len(lines) > 100:
            warnings.append(f"AGENTS.md is {len(lines)} lines (ICM target <= 100 lines)")
        errors.extend(check_markdown_links(root, AGENTS_PATH))

    if (root / ROUTING_GUIDE_PATH).is_file():
        errors.extend(check_markdown_links(root, ROUTING_GUIDE_PATH))

    manifest_file = root / MANIFEST_PATH
    if not manifest_file.is_file():
        errors.append(f"Missing {MANIFEST_PATH.as_posix()}")
        return errors, warnings, bundle_tokens

    manifest: dict[str, Any] = yaml.safe_load(manifest_file.read_text(encoding="utf-8")) or {}

    for task_name, spec in (manifest.get("task_types") or {}).items():
        if not isinstance(spec, dict):
            continue
        docs = list(spec.get("minimal_documents") or [])
        tokens, errs = _measure_bundle(root, docs)
        key = f"task:{task_name}"
        errors.extend(f"[{key}] {e}" for e in _check_lookup(root, spec))
        bundle_tokens[key] = tokens
        errors.extend(f"[{key}] {e}" for e in errs)
        if tokens > max_tokens:
            msg = f"[{key}] ~{tokens} tokens exceeds {max_tokens}-token ICM walk-test budget"
            (errors if strict_budget else warnings).append(msg)

    for mod_type, spec in (manifest.get("module_types") or {}).items():
        if not isinstance(spec, dict):
            continue
        modules = spec.get("modules") or ["checkout"]
        measured = []
        for mod in modules:
            docs = [d.replace("<module>", mod) for d in (spec.get("minimal_documents") or [])]
            measured.append((*_measure_bundle(root, docs), mod))
        tokens = max(m[0] for m in measured)
        errs = [e for m in measured for e in m[1]]
        sample_mod = next(m[2] for m in measured if m[0] == tokens)
        key = f"module:{mod_type}({sample_mod})"
        errors.extend(f"[{key}] {e}" for e in _check_lookup(root, spec))
        bundle_tokens[key] = tokens
        errors.extend(f"[{key}] {e}" for e in errs)
        if tokens > max_tokens:
            msg = f"[{key}] ~{tokens} tokens exceeds {max_tokens}-token ICM walk-test budget"
            (errors if strict_budget else warnings).append(msg)

    return errors, warnings, bundle_tokens


def route_tokens(root: pathlib.Path) -> dict[str, int]:
    """The whole read for implementing one module, as an agent walks it: COMPANY.md, the manifest, the module-implementation
    task bundle, the module's own AGENTS/SPEC/TESTS and its module-type bundle, each file counted once.
    Reported, not budgeted: the budget applies to each reading phase (see the manifest)."""
    manifest = yaml.safe_load((root / MANIFEST_PATH).read_text(encoding="utf-8")) or {}
    task = (manifest.get("task_types") or {}).get("module-implementation") or {}
    out = {}
    for spec in (manifest.get("module_types") or {}).values():
        for mod in (spec or {}).get("modules") or []:
            docs = ["docs/product/COMPANY.md", MANIFEST_PATH.as_posix(), *(task.get("minimal_documents") or []),
                    *(task.get("module_bundle_template") or []), *(spec.get("minimal_documents") or [])]
            out[mod] = _measure_bundle(root, [d.replace("<module>", mod) for d in docs])[0]
    return out


def check_gate_dir(gate_dir: pathlib.Path) -> tuple[bool, str]:
    """Validate <gate_dir>/check.md per ICM invariant #6 (first line 'pass' or 'fail: <why>')."""
    gate_file = gate_dir / "check.md"
    if not gate_file.is_file():
        return False, f"Missing check.md in {gate_dir}"
    lines = [ln.strip() for ln in gate_file.read_text(encoding="utf-8").splitlines() if ln.strip()]
    if not lines:
        return False, f"Empty check.md in {gate_dir}"
    first = lines[0]
    if first == "pass" or first.startswith("pass:"):
        return True, first
    if first.startswith("fail:"):
        reason = first[5:].strip()
        if not reason:
            return False, f"Malformed fail line without reason in {gate_file}"
        return False, first
    return False, f"Invalid first line in {gate_file}: '{first}' (expected 'pass' or 'fail: <why>')"


def write_gate_file(
    gate_dir: pathlib.Path,
    status: str,
    reason: str,
    task_id: str | None = None,
) -> pathlib.Path:
    """Write a deterministic ICM check.md gate file."""
    gate_dir.mkdir(parents=True, exist_ok=True)
    gate_file = gate_dir / "check.md"
    first_line = "pass" if status == "pass" else f"fail: {reason.strip() or 'unspecified'}"
    now_utc = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    body = [first_line, "", f"- Checked at (UTC): {now_utc}"]
    if task_id:
        body.append(f"- Task: {task_id}")
    if status == "pass" and reason.strip():
        body.append(f"- Notes: {reason.strip()}")
    gate_file.write_text("\n".join(body) + "\n", encoding="utf-8", newline="\n")
    return gate_file


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="ICM walk-test, token-budget, and check.md gate utility.")
    parser.add_argument("--root", type=pathlib.Path, default=ROOT, help="Repository root path")
    parser.add_argument("--max-tokens", type=int, default=DEFAULT_MAX_TOKENS, help="Per-step token budget")
    parser.add_argument("--strict-budget", action="store_true", help="Fail if any bundle exceeds --max-tokens")
    parser.add_argument("--check-gate", action="append", type=pathlib.Path, help="Verify check.md in step directory")
    parser.add_argument("--write-gate", type=pathlib.Path, help="Write check.md in step directory")
    parser.add_argument("--status", choices=["pass", "fail"], help="Gate verdict when using --write-gate")
    parser.add_argument("--reason", default="", help="Reason or note for --write-gate")
    parser.add_argument("--task", help="Optional task ID for --write-gate")
    args = parser.parse_args(argv)

    if args.write_gate:
        if not args.status:
            print("ERROR: --write-gate requires --status pass|fail", file=sys.stderr)
            return 1
        out = write_gate_file(args.write_gate, args.status, args.reason, args.task)
        print(f"Wrote ICM gate: {out}")
        return 0 if args.status == "pass" else 1

    if args.check_gate:
        all_ok = True
        for gdir in args.check_gate:
            ok, msg = check_gate_dir(gdir)
            print(f"{'PASS' if ok else 'FAIL'}: {gdir} -> {msg}")
            if not ok:
                all_ok = False
        return 0 if all_ok else 1

    errors, warnings, bundles = run_walk_test(
        args.root.resolve(),
        max_tokens=args.max_tokens,
        strict_budget=args.strict_budget,
    )
    print(f"ICM walk test: {len(bundles)} bundles checked (budget={args.max_tokens} tokens)")
    for k, tok in sorted(bundles.items()):
        flag = " [OVER BUDGET]" if tok > args.max_tokens else ""
        print(f"  - {k}: ~{tok} tokens{flag}")
    routes = route_tokens(args.root.resolve())
    if routes:
        top = sorted(routes.items(), key=lambda kv: -kv[1])[:5]
        print("Whole module-implementation route, largest five (reported, not budgeted): "
              + ", ".join(f"{m} ~{t}" for m, t in top))
    for w in warnings:
        print(f"WARN: {w}")
    for e in errors:
        print(f"ERROR: {e}", file=sys.stderr)
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
