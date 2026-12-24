"""Naming gates for the documentation set (ADR-0030). Run from the repository root:

    python3 -I tools/check_naming.py

Rules:
1. every key in a JSON example under docs/api/contracts and in EVENT_SCHEMAS.md is camelCase;
2. no contract or event field appears in its retired snake_case spelling in the documents, except in the
   storage documents (database schema, conventions, migrations, sagas) where column names are correct;
3. error-catalogue.yaml entry keys are camelCase (single words allowed);
4. file and folder names: docs use UPPER_SNAKE.md or kebab-case, tools Python files are snake_case,
   tests files are snake_case with dots;
5. `.env.example`, when present, names variables in SCREAMING_SNAKE_CASE.
"""
import json
import os
import subprocess
import re
import sys
from pathlib import Path

CAMEL = re.compile(r"^[a-z][a-z0-9]*([A-Z][a-z0-9]+)*$")
SNAKE_TOKEN = re.compile(r"(?<![\w.])([a-z][a-z0-9]*(?:_[a-z0-9]+)+)(?![\w(]|\.[a-z0-9])")
KEBAB = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")
KEBAB_DOC = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*-?$")
UPPER_SNAKE_MD = re.compile(r"^[A-Z][A-Z0-9]*(_[A-Z0-9]+)*$")
# a catalogue entry is named by its id, such as G-061.yaml or R-API-001.yaml (factory/decisions/FD-010.md item 1)
ENTRY_DIRS = ("docs/testing/gates/", "docs/process/rules/", "docs/product/tasks/")
ENTRY_ID = re.compile(r"^[A-Z][A-Z0-9]*(?:-[A-Z]+)*-\d{3}$")
SNAKE_FILE = re.compile(r"^[a-z][a-z0-9]*(_[a-z0-9]+)*$")
ENV_NAME = re.compile(r"^[A-Z][A-Z0-9]*(_[A-Z0-9]+)*$")

STORAGE_DOCS = (
    "docs/architecture/DATA_SCHEMA.md",
    "docs/architecture/DATA_SCHEMA_STAGE_A.md",
    "docs/architecture/DATA_SCHEMA_STAGE_B_TO_E.md",
    "docs/architecture/DATA_CONVENTIONS.md",
    "docs/architecture/MIGRATIONS.md",
    "docs/architecture/migration-ledger.md",
    "docs/architecture/CONSISTENCY_AND_SAGAS.md",
    "docs/architecture/NAMING_CONVENTIONS.md",
    "docs/adr/0030-naming-conventions-camelcase-json-snake-case-database.md",
    "docs/adr/0014-",
    "docs/adr/0016-",
    "docs/adr/0026-",
    "docs/adr/0032-",
)
SKIP_PREFIXES = (
    "docs/context/",
    "docs/architecture/sql/",
    "tools/fixtures/",
    "plans/",
    "node_modules/",
    ".agents/",
    ".tmp-docs-venv/",
    ".git/",
    ".next/",
    ".pnpm-store/",
    ".ruff_cache/",
    ".codex/",
    ".impeccable/",
    ".kilo/",
    ".github/",
    ".githooks/",
    "graphify-out/",
)
SKIP_DIRS = {
    "node_modules",
    ".agents",
    ".tmp-docs-venv",
    ".git",
    ".next",
    ".pnpm-store",
    ".ruff_cache",
    ".codex",
    ".impeccable",
    ".kilo",
    ".github",
    ".githooks",
    "graphify-out",
    "__pycache__",
    "reference",
}


def tracked_files(root: Path) -> list[str] | None:
    """Files git tracks under root (POSIX paths), or None when root is not a git work tree. Checks read tracked
    files only, so a stray worktree, build output or scratch folder never changes their result."""
    try:
        out = subprocess.run(["git", "-C", str(root), "ls-files", "-z"], capture_output=True, check=True)
    except (OSError, subprocess.CalledProcessError):
        return None
    if subprocess.run(["git", "-C", str(root), "rev-parse", "--show-toplevel"], capture_output=True, text=True).stdout.strip() != root.resolve().as_posix():
        return None
    return sorted(p for p in out.stdout.decode("utf-8").split("\0") if p)


def iter_repo_files(root: Path, suffix: str | None = None):
    files = tracked_files(root)
    if files is not None:
        for rel in files:
            if (suffix and not rel.endswith(suffix)) or rel.startswith(SKIP_PREFIXES) or rel.endswith(".pyc"):
                continue
            if set(rel.split("/")[:-1]) & SKIP_DIRS or not (root / rel).is_file():
                continue
            yield root / rel, rel
        return
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = sorted(
            d for d in dirnames if d not in SKIP_DIRS
        )
        for name in sorted(filenames):
            if suffix and not name.endswith(suffix):
                continue
            p = Path(dirpath) / name
            rel = p.relative_to(root).as_posix()
            if rel.startswith(SKIP_PREFIXES) or rel.endswith(".pyc"):
                continue
            yield p, rel


def contract_files(root):
    return sorted((root / "docs/api/contracts").glob("*.md")) + [root / "docs/architecture/EVENT_SCHEMAS.md"]


def json_keys(node):
    if isinstance(node, dict):
        for k, v in node.items():
            yield k
            yield from json_keys(v)
    elif isinstance(node, list):
        for v in node:
            yield from json_keys(v)


def check_json_examples(root):
    errs = []
    for f in contract_files(root):
        text = f.read_text(encoding="utf-8")
        for block in re.findall(r"```json\n(.*?)```", text, re.S):
            try:
                data = json.loads(block)
            except ValueError:
                errs.append(f"{f.relative_to(root)}: a ```json block does not parse")
                continue
            for k in set(json_keys(data)):
                if not CAMEL.match(k):
                    errs.append(f"{f.relative_to(root)}: JSON example key {k!r} is not camelCase")
    return errs


def field_names(root):
    names = set()
    for f in sorted((root / "docs/api/contracts").glob("*.md")):
        names |= set(re.findall(r"^\| `([a-z][A-Za-z0-9]*)` \|", f.read_text(encoding="utf-8"), re.M))
    ev = (root / "docs/architecture/EVENT_SCHEMAS.md").read_text(encoding="utf-8")
    for line in ev.splitlines():
        if line.startswith("| ") and "`data` fields" not in line:
            names |= set(re.findall(r"`([a-z][A-Za-z0-9]*)`:", line))
    return {n for n in names if re.search(r"[A-Z]", n)}


def snake(name):
    return re.sub(r"([A-Z])", lambda m: "_" + m.group(1).lower(), name)


def check_retired_spellings(root):
    errs = []
    retired = {snake(n): n for n in field_names(root)}
    for f, rel in iter_repo_files(root, suffix=".md"):
        if rel.startswith(STORAGE_DOCS):
            continue
        fence = False
        for no, line in enumerate(f.read_text(encoding="utf-8").splitlines(), 1):
            if line.startswith("```"):
                fence = not fence
            if fence or line.startswith("Tables:"):
                continue
            for tok in SNAKE_TOKEN.findall(line):
                if tok in retired:
                    errs.append(f"{rel}:{no}: `{tok}` is the retired spelling of `{retired[tok]}` (ADR-0030)")
    return errs


def check_catalogue_keys(root):
    errs = []
    f = root / "docs/api/error-catalogue.yaml"
    for no, line in enumerate(f.read_text(encoding="utf-8").splitlines(), 1):
        m = re.match(r"\s*- \{(.*)\}\s*$", line)
        if not m:
            continue
        for key in re.findall(r"(?:^|, )([A-Za-z_]+):", m.group(1)):
            if not CAMEL.match(key):
                errs.append(f"error-catalogue.yaml:{no}: key {key} is not camelCase")
    return errs


def check_file_names(root):
    errs = []
    for f, rel in iter_repo_files(root):
        name = f.name
        stem = name.split(".")[0]
        if rel.startswith(ENTRY_DIRS) and name.endswith(".yaml"):
            if not ENTRY_ID.match(stem):
                errs.append(f"{rel}: a catalogue entry is named by its id, such as G-061.yaml or T0-001.yaml (FD-010, FD-013)")
        elif rel.startswith("docs/") and name.endswith((".md", ".yaml", ".json")):
            if not (UPPER_SNAKE_MD.match(stem) or KEBAB_DOC.match(stem)):
                errs.append(f"{rel}: documentation file names are UPPER_SNAKE.md or kebab-case")
        elif rel.startswith("docs/architecture/sql/") or rel.startswith("tests/sql/"):
            if name != "run.sh" and not SNAKE_FILE.match(stem):
                errs.append(f"{rel}: SQL file names are snake_case")
        elif rel.startswith("tools/") and name.endswith(".py"):
            if not SNAKE_FILE.match(stem):
                errs.append(f"{rel}: Python tool names are snake_case")
        if rel.startswith("docs/modules/") and rel.count("/") >= 3:
            module = rel.split("/")[2]
            if not KEBAB.match(module):
                errs.append(f"{rel}: module folder {module} is not kebab-case")
    env = root / ".env.example"
    if env.exists():
        for no, line in enumerate(env.read_text(encoding="utf-8").splitlines(), 1):
            m = re.match(r"\s*([A-Za-z0-9_]+)\s*=", line)
            if m and not ENV_NAME.match(m.group(1)):
                errs.append(f".env.example:{no}: variable {m.group(1)} is not SCREAMING_SNAKE_CASE")
    return errs


def run(root):
    return (check_json_examples(root) + check_retired_spellings(root)
            + check_catalogue_keys(root) + check_file_names(root))


if __name__ == "__main__":
    repo = Path(__file__).resolve().parent.parent
    problems = run(repo)
    print(f"naming: {len(field_names(repo))} camelCase contract and event fields checked against retired spellings")
    for p in problems:
        print("ERROR", p)
    sys.exit(1 if problems else 0)
