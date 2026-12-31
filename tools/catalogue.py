"""The catalogues kept one entry per file: quality gates, engineering rules and factory decisions (factory/decisions/FD-010.md).

Two pull requests that each add an entry then never change the same file. Every reader loads them from here, sorted by id.
"""
import re
from pathlib import Path

GATES = Path("docs/testing/gates")
RULES = Path("docs/process/rules")
DECISIONS = Path("factory/decisions")

ENTRY = re.compile(r"^[A-Z]+(?:-[A-Z]+)*-\d{3}\.yaml$")
DECISION = re.compile(r"^FD-\d{3}\.md$")


def entries(root: Path, rel: Path) -> list[dict]:
    """Every entry in the folder, sorted by id. Fails on a file whose name is not its id, or that is not one entry."""
    import yaml  # G-001's commit hook reads decision ids on a bare python3 without PyYAML (FD-010)

    folder = root / rel
    if not folder.is_dir():
        raise SystemExit(f"{rel.as_posix()} is missing")
    out, problems = [], []
    for path in sorted(folder.iterdir()):
        if path.name == "README.md":
            continue
        where = f"{rel.as_posix()}/{path.name}"
        if not ENTRY.match(path.name):
            problems.append(f"{where}: not an entry file; name it <id>.yaml")
            continue
        try:
            # libyaml's parser, about ten times faster, where PyYAML was built with it (FD-018)
            data = yaml.load(path.read_text(encoding="utf-8"), Loader=getattr(yaml, "CSafeLoader", yaml.SafeLoader))
        except yaml.YAMLError as e:
            problems.append(f"{where}: not valid YAML: {' '.join(str(e).split())}")
            continue
        if not isinstance(data, dict):
            problems.append(f"{where}: must be one mapping")
        elif data.get("id") != path.stem:
            problems.append(f"{where}: id is {data.get('id')!r}; a file is named by its entry's id")
        else:
            out.append(data)
    if problems:
        raise SystemExit("\n".join(problems))
    return sorted(out, key=lambda e: e["id"])


def gates(root: Path) -> list[dict]:
    return entries(root, GATES)


def rules(root: Path) -> list[dict]:
    return entries(root, RULES)


def decision_ids(root: Path) -> set[str]:
    """The decisions in factory/decisions/: each file is FD-NNN.md and opens with its `# FD-NNN:` heading."""
    folder = root / DECISIONS
    if not folder.is_dir():
        return set()
    found = set()
    for path in folder.iterdir():
        if DECISION.match(path.name) and path.read_text(encoding="utf-8").startswith(f"# {path.stem}:"):
            found.add(path.stem)
    return found


# the single-file catalogues FD-010 and FD-013 replaced, each with the folder of its entries; a pull request that
# brings one back appends to a shared file again
RETIRED = {
    "docs/testing/quality-gates.yaml": ("docs/testing/gates/", "FD-010"),
    "docs/process/rule-register.yaml": ("docs/process/rules/", "FD-010"),
    "docs/product/tasks.yaml": ("docs/product/tasks/", "FD-013"),
}
INDEX = Path("factory/DECISIONS.md")
DECISION_HEADING = re.compile(r"^#{1,6}\s+FD-\d{3}\b", re.M)


def layout_problems(root: Path, tracked: list[str], views: list[str]) -> list[str]:
    """What breaks the one-file-per-entry layout (factory/decisions/FD-010.md item 4).

    `tracked` is every path git tracks (git ls-files); `views` are the files tools/build_views.py builds.
    """
    problems = []
    index = root / INDEX
    if index.is_file():
        for m in DECISION_HEADING.finditer(index.read_text(encoding="utf-8")):
            line = index.read_text(encoding="utf-8").count("\n", 0, m.start()) + 1
            problems.append(f"{INDEX.as_posix()}:{line}: a decision heading in the index; a decision is its own file, factory/decisions/FD-NNN.md (FD-010)")
    for rel, (folder_now, decision) in RETIRED.items():
        if (root / rel).exists():
            problems.append(f"{rel}: the single-file catalogue is retired; one file per entry in {folder_now} ({decision})")
    folder = root / DECISIONS
    if folder.is_dir():
        for path in sorted(folder.iterdir()):
            where = f"{DECISIONS.as_posix()}/{path.name}"
            if path.name == "README.md":
                continue
            if not DECISION.match(path.name):
                problems.append(f"{where}: not a decision file; name it FD-NNN.md (FD-010)")
            elif not path.read_text(encoding="utf-8").startswith(f"# {path.stem}:"):
                problems.append(f"{where}: must open with its heading `# {path.stem}: <title>`, or no check finds the decision (FD-010)")
    for view in sorted(set(views) & set(tracked)):
        problems.append(f"{view}: a built view is committed; git rm --cached it, since tools/build_views.py builds it (FD-010)")
    return problems
