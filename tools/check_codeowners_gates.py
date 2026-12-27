"""Every file that defines a check is code-owned, so the factory's merge stage can never land a change that
weakens a check without the founder (factory/DECISIONS.md).

A path must match a pattern in .github/CODEOWNERS when it is:
  - any tracked file under CHECK_ROOTS (tools, tests, workflows, git hooks, the shared tsconfig, the factory), so a
    config that no gate names, such as a new test runner's, is owned from its first commit;
  - any tracked file at the repository root, except ROOT_ALLOWED;
  - an agent instruction file (AGENTS.md or CLAUDE.md anywhere), or under docs/process/, .claude/, .codex/ or .agents/,
    except the skills in .claude/skills/ and .agents/skills/, whose SKILL.md front matter may hold only name and
    description;
  - a file in CONFIG, or under a folder in it (the gate catalogue, the Definition of Done, the Python tool requirements);
  - check code or configuration named in a gate's tool, command or proof in docs/testing/gates/, or in
    a `run:` step of a workflow in .github/workflows/.
What a check runs against, such as a spec or a contract, is the data it checks, not the check, so it is not
required here.

    python3 -I tools/check_codeowners_gates.py [--root DIR]
    python3 -I tools/check_codeowners_gates.py --planned [--root DIR] < FILES
Exit code 0 when every such path is owned, 1 with one line per unowned path otherwise. --planned reads the
files a plan names, one on each line, existing or not, and prints which of them will need an owner that .github/CODEOWNERS does not have yet, and exits 0; the
factory asks it at founder_plan (factory/DECISIONS.md, FD-001).
"""
import argparse
import pathlib
import re
import subprocess
import sys

import yaml
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import catalogue  # noqa: E402  one file per gate, rule and decision (FD-010)

CONFIG = ["docs/testing/gates/", "docs/testing/DEFINITION_OF_DONE.md", "docs/testing/test-quality-rules.md", "tools/requirements.txt"]
ROOT_ALLOWED = {"README.md", ".gitmessage"}
CHECK_ROOTS = ("tools/", "tests/", ".github/", ".githooks/", "packages/config-ts/", "factory/")
INSTRUCTION_DIRS = ("docs/process/", "factory/", ".claude/", ".codex/", ".agents/")
# skills are guidance, merged on the factory's checks (factory/DECISIONS.md item 8); everything else the harnesses load
# from .claude/ and .agents/ stays owned, and a skill's front matter may hold only these keys, so a skill can carry
# no hooks, pre-approved tools, model or subagent settings
SKILL_DIRS = (".claude/skills/", ".agents/skills/")
SKILL_KEYS = {"name", "description"}
SKILL_SHELL = re.compile(r"!`|^[ \t]*(?:`{3,}|~{3,})[ \t]*!", re.M)
LICENCE_NAMES = {"license", "license.md", "license.txt", "licence", "licence.md", "licence.txt", "copying"}


def folded(path: str) -> str:
    """The path as a case-insensitive checkout sees it, for the agent-folder tests."""
    return path.lower()


def plain_skill_file(path: str) -> bool:
    """A skill file that may merge unowned: its SKILL.md, a reference page, or its licence."""
    rest = pathlib.PurePosixPath(path).parts[2:]
    if len(rest) == 2 and rest[1].lower() == "skill.md":
        return True
    if len(rest) == 2 and rest[1].lower() in LICENCE_NAMES:
        return True
    return len(rest) >= 3 and rest[1] == "references" and rest[-1].lower().endswith(".md")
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
    for gate in catalogue.gates(root):
        for field in ("tool", "command", "proof"):
            for path in named_paths(str(gate.get(field) or ""), file_set):
                need.setdefault(path, f"{gate['id']} {field}")
    for workflow in sorted((root / ".github/workflows").glob("*.y*ml")):
        for job in (yaml.safe_load(workflow.read_text(encoding="utf-8")) or {}).get("jobs", {}).values():
            for step in job.get("steps", []) or []:
                for path in named_paths(step.get("run", ""), file_set):
                    need.setdefault(path, f"{workflow.name} step '{step.get('name', '')}'")
    for f in files:
        if folded(f).startswith(SKILL_DIRS) and plain_skill_file(f):
            continue
        if folded(f).startswith(INSTRUCTION_DIRS) or pathlib.PurePosixPath(f).name in INSTRUCTION_NAMES:
            need.setdefault(f, "agent instructions or the factory")
        elif f.startswith(CHECK_ROOTS):
            need.setdefault(f, "check code")
        elif "/" not in f and f not in ROOT_ALLOWED:
            need.setdefault(f, "repository root configuration")
    for f in files:
        if any(f == c or (c.endswith("/") and f.startswith(c)) for c in CONFIG):
            need.setdefault(f, "check configuration")
    return need


def check(root: pathlib.Path, files: list[str] | None = None) -> list[str]:
    files = tracked(root) if files is None else files
    owners = root / ".github/CODEOWNERS"
    if not owners.exists():
        return [".github/CODEOWNERS: missing"]
    patterns = owned_patterns(owners.read_text(encoding="utf-8"))
    unowned = [f"{path}: defines a check ({why}) but no .github/CODEOWNERS pattern owns it" for path, why in sorted(required(root, files).items()) if not any(p.match(path) for p in patterns)]
    return unowned + skill_errors(root, files, patterns)


def unowned_planned(root: pathlib.Path, files: list[str], planned: list[str]) -> list[str]:
    """The planned files that must be owned and are not. A folder or a wildcard is no file, so it names none."""
    planned = [f.strip().replace("\\", "/").removeprefix("./") for f in planned if f.strip()]
    patterns = owned_patterns((root / ".github/CODEOWNERS").read_text(encoding="utf-8"))
    need = required(root, sorted({*files, *planned}))
    return [f for f in planned if f in need and "*" not in f and not (root / f).is_dir() and not any(p.match(f) for p in patterns)]


def skill_errors(root: pathlib.Path, files: list[str], patterns: list[re.Pattern]) -> list[str]:
    """An unowned skill may hold only a name and a description in its front matter, and never a !`command`."""
    errs = []
    for f in files:
        if not (folded(f).startswith(SKILL_DIRS) and plain_skill_file(f)) or any(p.match(f) for p in patterns):
            continue
        text = (root / f).read_text(encoding="utf-8")
        if f.lower().endswith(".md") and SKILL_SHELL.search(text):
            errs.append(f"{f}: a !`command` runs a shell command when the skill loads; only a skill the founder reviews may hold one")
        if pathlib.PurePosixPath(f).name.lower() != "skill.md":
            continue
        m = re.match(r"---\r?\n(.*?)\r?\n---\r?\n", text, re.S)
        try:
            data = yaml.safe_load(m.group(1)) if m else {}
        except yaml.YAMLError:
            data = None
        keys = set(data) if isinstance(data, dict) else {"(front matter that is not a mapping)"}
        extra = sorted(str(k) for k in keys - SKILL_KEYS)
        if not m:
            errs.append(f"{f}: a skill needs front matter with a name and a description")
        elif extra:
            errs.append(f"{f}: front matter key(s) {', '.join(extra)} can change what an agent may run; only name and description are allowed in a skill the founder does not review")
    return errs


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--root", default=str(pathlib.Path(__file__).resolve().parent.parent))
    parser.add_argument("--planned", action="store_true", help="name the files on standard input that will need an owner")
    args = parser.parse_args(argv)
    root = pathlib.Path(args.root)
    if args.planned:
        for f in unowned_planned(root, tracked(root), sys.stdin.buffer.read().decode("utf-8").splitlines()):
            sys.stdout.buffer.write(f"{f}\n".encode("utf-8"))
        return 0
    errors = check(root)
    for e in errors:
        print(e, file=sys.stderr)
    if errors:
        print(f"{len(errors)} unowned check path(s)", file=sys.stderr)
        return 1
    print("codeowners OK: every path that defines a check is owned")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
