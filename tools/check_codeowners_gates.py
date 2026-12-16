#!/usr/bin/env python3
"""Every file that defines a check is code-owned, so the factory's merge stage can never land a change that
weakens a check without the founder (factory/DECISIONS.md).

A path must match a pattern in .github/CODEOWNERS when it is:
  - any tracked file under CHECK_ROOTS (tools, tests, workflows, git hooks, the shared tsconfig, the factory), so a
    config that no gate names, such as a new test runner's, is owned from its first commit;
  - any tracked file at the repository root, except ROOT_ALLOWED;
  - an agent instruction file (AGENTS.md or CLAUDE.md anywhere), under docs/process/ or .codex/, or an agent hook
    configuration (.claude/settings.json, .agents/hooks.json);
  - one of the files in CONFIG (the gate catalogue, the Definition of Done, the Python tool requirements);
  - check code or configuration named in a gate's tool, command or proof in docs/testing/quality-gates.yaml, or in
    a `run:` step of a workflow in .github/workflows/.
What a check runs against, such as a spec or a contract, is the data it checks, not the check, so it is not
required here.

    python3 -I tools/check_codeowners_gates.py [--root DIR]
Exit code 0 when every such path is owned, 1 with one line per unowned path otherwise.
"""
import argparse
import pathlib
import re
import subprocess
import sys

import yaml

CONFIG = ["docs/testing/quality-gates.yaml", "docs/testing/DEFINITION_OF_DONE.md", "docs/testing/test-quality-rules.md", "tools/requirements.txt"]
# root files that define no check and give no agent instructions; skills-lock.json records the skills' sources
ROOT_ALLOWED = {"README.md", ".gitmessage", "skills-lock.json"}
CHECK_ROOTS = ("tools/", "tests/", ".github/", ".githooks/", "packages/config-ts/", "factory/")
# the agent hook configuration; skills are guidance, merged after two reviews (factory/DECISIONS.md item 8)
INSTRUCTION_DIRS = ("docs/process/", "factory/", ".claude/settings.json", ".codex/", ".agents/hooks.json")
INSTRUCTION_NAMES = ("AGENTS.md", "CLAUDE.md")
TOKEN = re.compile(r"[A-Za-z0-9_.@/-]+")


def pattern_regex(pattern: str) -> re.Pattern:
    """A CODEOWNERS pattern as a regular expression over repository-relative paths (GitHub's gitignore rules)."""
    anchored = pattern.startswith("/") or "/" in pattern.rstrip("/")
    body = pattern.strip("/")
    out = []
    i = 0
    while i < len(body):
        if body.startswith("**/", i):
            out.append("(?:.*/)?")
            i += 3
        elif body.startswith("**", i):
            out.append(".*")
            i += 2
        elif body[i] == "*":
            out.append("[^/]*")
            i += 1
        elif body[i] == "?":
            out.append("[^/]")
            i += 1
        else:
            out.append(re.escape(body[i]))
            i += 1
    prefix = "" if anchored or body.startswith("**/") else "(?:.*/)?"
    # a pattern matches the path itself and, when the path is a directory, everything under it
    return re.compile(f"^{prefix}{''.join(out)}(?:/.*)?$")


def owned_patterns(codeowners: str) -> list[re.Pattern]:
    patterns = []
    for line in codeowners.splitlines():
        parts = line.split("#", 1)[0].split()
        if len(parts) >= 2:
            patterns.append(pattern_regex(parts[0]))
    return patterns


def tracked(root: pathlib.Path) -> list[str]:
    out = subprocess.run(["git", "ls-files", "-z"], cwd=root, capture_output=True, check=True).stdout.decode("utf-8")
    return [p for p in out.split("\0") if p]


def named_paths(text: str, files: set[str]) -> set[str]:
    """The check code and configuration files a piece of text names, such as a gate command or a CI step."""
    found = set()
    for token in TOKEN.findall(text or ""):
        token = token.removeprefix("./").rstrip("/.,:")
        if token in files and ("/" not in token or token.startswith(CHECK_ROOTS)):
            found.add(token)
    return found


def required(root: pathlib.Path, files: list[str]) -> dict[str, str]:
    """Each path that must be owned, with the reason."""
    file_set = set(files)
    need: dict[str, str] = {}
    catalogue = yaml.safe_load((root / "docs/testing/quality-gates.yaml").read_text(encoding="utf-8"))
    for gate in catalogue.get("gates", []):
        for field in ("tool", "command", "proof"):
            for path in named_paths(str(gate.get(field) or ""), file_set):
                need.setdefault(path, f"{gate['id']} {field}")
    for workflow in sorted((root / ".github/workflows").glob("*.y*ml")):
        for job in (yaml.safe_load(workflow.read_text(encoding="utf-8")) or {}).get("jobs", {}).values():
            for step in job.get("steps", []) or []:
                for path in named_paths(step.get("run", ""), file_set):
                    need.setdefault(path, f"{workflow.name} step '{step.get('name', '')}'")
    for f in files:
        if f.startswith(INSTRUCTION_DIRS) or pathlib.PurePosixPath(f).name in INSTRUCTION_NAMES:
            need.setdefault(f, "agent instructions or the factory")
        elif f.startswith(CHECK_ROOTS):
            need.setdefault(f, "check code")
        elif "/" not in f and f not in ROOT_ALLOWED:
            need.setdefault(f, "repository root configuration")
    for f in CONFIG:
        if f in file_set:
            need.setdefault(f, "check configuration")
    return need


def check(root: pathlib.Path, files: list[str] | None = None) -> list[str]:
    files = tracked(root) if files is None else files
    owners = root / ".github/CODEOWNERS"
    if not owners.exists():
        return [".github/CODEOWNERS: missing"]
    patterns = owned_patterns(owners.read_text(encoding="utf-8"))
    return [f"{path}: defines a check ({why}) but no .github/CODEOWNERS pattern owns it" for path, why in sorted(required(root, files).items()) if not any(p.match(path) for p in patterns)]


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--root", default=str(pathlib.Path(__file__).resolve().parent.parent))
    errors = check(pathlib.Path(parser.parse_args(argv).root))
    for e in errors:
        print(e, file=sys.stderr)
    if errors:
        print(f"{len(errors)} unowned check path(s)", file=sys.stderr)
        return 1
    print("codeowners OK: every path that defines a check is owned")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
