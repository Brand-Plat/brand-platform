"""Commit and pull-request format gate ("no ID, no change"). Run from the repository root:

    python3 -I tools/check_commit.py --message FILE [--staged-paths]
    python3 -I tools/check_commit.py --pr-title TITLE --pr-body FILE --branch NAME [--paths FILE]
    python3 -I tools/check_commit.py --branch NAME   (pre-push hook: the branch rule alone)

Rules (docs/process/ENGINEERING_WORKFLOW.md sections 1 to 3):
1. the subject is `<type>(<scope>): <subject>`, at most 72 characters, lowercase first letter, no trailing period;
2. a `Task:` trailer names one task that exists in the task files, or, for a change to the factory itself, a decision
   file factory/decisions/FD-NNN.md (FD-010); such a change touches no platform code (apps/, packages/);
3. a `Req:` trailer is required when the change touches apps/server/src/modules/, and every id in it exists in a module SPEC.md;
4. a branch is `<type>/<task-id>-<slug>` (or `deps/<slug>`), its task or factory decision exists, and in a pull request
   its id equals the Task trailer.
Exit status 0 only when every rule passes; messages start with ERROR.
"""
import argparse
import re
import subprocess
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent / "tasks"))
import load as backlog  # noqa: E402  the shared loader for docs/product/tasks.yaml
sys.path.insert(0, str(Path(__file__).resolve().parent))
import catalogue  # noqa: E402  one file per gate, rule and decision (FD-010)

ROOT = Path(__file__).resolve().parent.parent
TYPES = ("feat", "fix", "perf", "refactor", "style", "docs", "test", "build", "ci", "chore", "revert")
SUBJECT = re.compile(r"^(?P<type>" + "|".join(TYPES) + r")\((?P<scope>[a-z0-9]+(?:-[a-z0-9]+)*)\): (?P<text>[a-z0-9].*)$")
TASK_ID = backlog.ID_RE
REQ_ID = re.compile(r"^[A-Z]{2,4}-\d{3}$")
TRAILER = re.compile(r"^([A-Za-z][A-Za-z0-9-]*): (.+)$")
BRANCH = re.compile(r"^(?P<type>" + "|".join(TYPES) + r")/(?P<task>[a-z0-9]{1,2}-\d{3})-[a-z0-9]+(?:-[a-z0-9]+)*$")
MODULE_PATH = "apps/server/src/modules/"
# the factory's own work is decided in factory/DECISIONS.md, not in the platform backlog (factory/DECISIONS.md, FD-003)
DECISION_ID = re.compile(r"^FD-\d{3}$")
DECISIONS = "factory/decisions/"
PLATFORM_PATHS = ("apps/", "packages/")
MAX_SUBJECT = 72
# R-TEST-024: a bug fix adds a test. A fix is a `fix(...)` subject; code is a source file under these folders.
CODE_DIRS = ("apps/", "packages/", "tools/", ".githooks/")
CODE_FILE = re.compile(r"\.(?:[cm]?[jt]sx?|py|sql|sh)$")
TEST_FILE = re.compile(r"(?:^|/)(?:tests?|__tests__|fixtures)/|\.(?:test|spec)\.[cm]?[jt]sx?$|(?:^|/)test_[^/]+\.py$|_test\.py$")


def task_ids(root: Path) -> set[str]:
    return backlog.plain_task_ids(root)


def decision_ids(root: Path) -> set[str]:
    return catalogue.decision_ids(root)


def requirement_ids(root: Path) -> set[str]:
    found: set[str] = set()
    token = re.compile(r"\b[A-Z]{2,4}-\d{3}\b")
    for path in root.glob("docs/modules/*/SPEC.md"):
        found.update(token.findall(path.read_text(encoding="utf-8")))
    return found


def check_subject(subject: str) -> list[str]:
    errors = []
    if len(subject) > MAX_SUBJECT:
        errors.append(f"subject is {len(subject)} characters; the limit is {MAX_SUBJECT}")
    if not SUBJECT.match(subject):
        errors.append(
            "subject must look like `type(scope): lowercase text` with type one of "
            + ", ".join(TYPES)
            + " and a kebab-case scope"
        )
    if subject.endswith("."):
        errors.append("subject must not end with a period")
    return errors


def check_trailers(task: str | None, reqs: str | None, paths: list[str], root: Path) -> list[str]:
    errors = []
    if task is None:
        errors.append("missing `Task: <id>` trailer (no ID, no change)")
    elif DECISION_ID.match(task):
        if task not in decision_ids(root):
            errors.append(f"Task {task} is not a decision file {DECISIONS}{task}.md")
        platform = [p for p in paths if p.startswith(PLATFORM_PATHS)]
        if platform:
            errors.append(f"Task {task} is a factory decision, but the change touches platform code ({platform[0]}); "
                          "platform work names a task in docs/product/tasks.yaml")
    elif not TASK_ID.match(task):
        errors.append(f"Task trailer {task!r} is not a task id such as T0-041 or a factory decision such as FD-003")
    elif task not in task_ids(root):
        errors.append(f"Task {task} is not a task in the task files")
    touches_modules = any(p.startswith(MODULE_PATH) for p in paths)
    if touches_modules and not reqs:
        errors.append(f"missing `Req: <ids>` trailer: the change touches {MODULE_PATH}")
    if reqs:
        known = requirement_ids(root)
        for req in [r.strip() for r in reqs.split(",") if r.strip()]:
            if not REQ_ID.match(req):
                errors.append(f"Req {req!r} is not a requirement id such as INV-001")
            elif known and req not in known:
                errors.append(f"Req {req} is not defined in any docs/modules/*/SPEC.md")
    return errors


def last_paragraph_trailers(text: str) -> dict[str, str]:
    paragraphs = [p for p in re.split(r"\n\s*\n", text.strip()) if p.strip()]
    found: dict[str, str] = {}
    if len(paragraphs) < 2:
        return found
    for line in paragraphs[-1].splitlines():
        match = TRAILER.match(line.strip())
        if match:
            found[match.group(1)] = match.group(2).strip()
    return found


def body_trailers(text: str) -> dict[str, str]:
    found: dict[str, str] = {}
    for line in text.splitlines():
        match = re.match(r"^(Task|Req): (.*\S)\s*$", line)
        if match and match.group(1) not in found:
            found[match.group(1)] = match.group(2).strip()
    return found


def check_fix_has_test(subject: str, paths: list[str]) -> list[str]:
    """A `fix(...)` change to code must add or change a test in the same commit or pull request (R-TEST-024)."""
    match = SUBJECT.match(subject)
    if not match or match.group("type") != "fix":
        return []
    code = [p for p in paths if p.startswith(CODE_DIRS) and CODE_FILE.search(p) and not TEST_FILE.search(p)]
    if code and not any(TEST_FILE.search(p) for p in paths):
        return [f"a fix changes code ({code[0]}) but adds or changes no test; add the test that fails without the fix (R-TEST-024)"]
    return []


def check_message(text: str, paths: list[str], root: Path, branch: str | None = None) -> list[str]:
    lines = [line for line in text.splitlines() if not line.startswith("#")]
    text = "\n".join(lines).strip("\n")
    if not text.strip():
        return ["empty commit message"]
    subject = text.splitlines()[0]
    errors = check_subject(subject)
    trailers = last_paragraph_trailers(text)
    errors += check_trailers(trailers.get("Task"), trailers.get("Req"), paths, root)
    errors += check_fix_has_test(subject, paths)
    match = BRANCH.match(branch or "")
    if match and trailers.get("Task") and match.group("task") != trailers["Task"].lower():
        errors.append(f"the commit names Task {trailers['Task']} but its pull request's branch is for {match.group('task').upper()}: "
                      "a pull request carries one task's commits, so start the branch from origin/main, never from another "
                      "pull request's branch (factory/decisions/FD-010.md)")
    return errors


def check_branch(branch: str, root: Path) -> list[str]:
    if branch.startswith("deps/"):
        return []
    match = BRANCH.match(branch)
    if not match:
        return [
            f"branch {branch!r} must look like type/t0-041-slug (type one of {', '.join(TYPES)}; "
            "docs/process/ENGINEERING_WORKFLOW.md section 2); rename it with git branch -m <new-name>"
        ]
    task = match.group("task").upper()
    if DECISION_ID.match(task):
        return [] if task in decision_ids(root) else [f"branch names {task}, which is not a decision in {DECISIONS}"]
    if task not in task_ids(root):
        return [f"branch names {task}, which is not a task in the task files"]
    return []


def check_pr(title: str, body: str, branch: str, paths: list[str], root: Path, base: str | None = None) -> list[str]:
    errors = check_subject(title)
    trailers = body_trailers(body)
    errors += check_trailers(trailers.get("Task"), trailers.get("Req"), paths, root)
    errors += check_fix_has_test(title, paths)
    errors += check_branch(branch, root)
    match = BRANCH.match(branch)
    if match and trailers.get("Task") and match.group("task") != trailers["Task"].lower():
        errors.append(f"branch names {match.group('task').upper()} but the Task trailer says {trailers['Task']}")
    if base is not None and base != "main":
        errors.append(f"the pull request's base is {base}; every pull request merges into main, so merge origin/main "
                      "into the branch and change the base to main; never rebase a pushed branch (factory/decisions/FD-010.md)")
    return errors


def concludes_main_merge() -> bool:
    """Whether this commit finishes merging origin/main into the branch: git holds MERGE_HEAD, and it is main.

    Such a commit brings in what main already merged, so its paths are main's, not the branch's task's, and CI checks
    only a pull request's own commits (git rev-list --no-merges). The factory starts this merge to resolve a conflict
    with main (factory/decisions/FD-010.md item 5); a pushed branch is never rebased.
    """
    head = subprocess.run(["git", "rev-parse", "-q", "--verify", "MERGE_HEAD"], capture_output=True, text=True, check=False)
    if head.returncode != 0:
        return False
    heads = head.stdout.split()
    return bool(heads) and all(
        subprocess.run(["git", "merge-base", "--is-ancestor", h, "refs/remotes/origin/main"], capture_output=True, check=False).returncode == 0
        for h in heads
    )


def staged_paths() -> list[str]:
    result = subprocess.run(["git", "diff", "--cached", "--name-only"], capture_output=True, text=True, check=False)
    if result.returncode != 0:
        raise SystemExit("ERROR could not list staged files: " + result.stderr.strip())
    return [line for line in result.stdout.splitlines() if line]


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--message", help="commit message file (commit-msg hook)")
    parser.add_argument("--staged-paths", action="store_true", help="read changed paths from git (hook mode)")
    parser.add_argument("--pr-title")
    parser.add_argument("--pr-body", help="file holding the pull request description")
    parser.add_argument("--branch", help="the branch; with --message, the commit's Task must be the branch's")
    parser.add_argument("--pr-base", help="the pull request's base branch, which must be main")
    parser.add_argument("--paths", help="file with one changed path per line (pull request mode)")
    parser.add_argument("--root", default=str(ROOT), help="repository root (tests)")
    args = parser.parse_args(argv)
    root = Path(args.root)
    paths: list[str] = []
    if args.staged_paths:
        paths = staged_paths()
    if args.paths:
        paths = [line.strip() for line in Path(args.paths).read_text(encoding="utf-8").splitlines() if line.strip()]
    if args.message and args.staged_paths and concludes_main_merge():
        print("commit format: a merge of origin/main, checked as main's own commits were (FD-010)")
        return 0
    if args.message:
        errors = check_message(Path(args.message).read_text(encoding="utf-8"), paths, root, args.branch)
    elif args.pr_title is not None and args.pr_body and args.branch:
        errors = check_pr(args.pr_title, Path(args.pr_body).read_text(encoding="utf-8"), args.branch, paths, root, args.pr_base)
    elif args.branch and args.pr_title is None and not args.pr_body:
        errors = check_branch(args.branch, root)
    else:
        parser.error("give --message, --pr-title with --pr-body and --branch, or --branch alone")
    for error in errors:
        print(f"ERROR {error}")
    if errors:
        return 1
    print("commit format OK")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
