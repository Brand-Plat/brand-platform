"""Quality-gate catalogue checker and generator. Run from the repository root:

    python3 -I tools/check_gates.py            # verify
    python3 -I tools/check_gates.py --write    # build docs/testing/QUALITY_GATES.md, a view that is not committed
    python3 -I tools/check_gates.py --require-installed    # after pnpm install: every pnpm exec command must resolve

Checks on docs/testing/gates/, one file per gate (factory/decisions/FD-010.md):
1. every gate has the required fields with valid values; ids match G-NNN and name their files;
2. every owner is a task in docs/product/tasks/, or for a factory gate a decision in factory/decisions/
   (factory work is not in the platform's backlog, FD-003 item 6);
3. a gate whose status is "exists" names a file that exists in the repository, or runs `pnpm <script>` for a script
   of the root package.json or `pnpm exec <tool>` for one of its dev dependencies;
4. a gate that blocks has a non-empty proof, and replacedBy names a gate that exists;
5. every `pnpm` command in the command table of docs/testing/TEST_INFRASTRUCTURE.md section 1 is in the catalogue;
6. (retired: the table in docs/testing/QUALITY_GATES.md is built, never committed, FD-010);
7. a gate that exists and runs on pull requests names its job in .github/workflows/ci.yml (ci_job), that job
   runs the gate's command and the aggregate `gates` job needs it; a planned gate names no job. A test file that
   `pnpm test` runs counts as run in a job that runs `pnpm test` (FD-015), and a gate with `ci_step: catalogue` counts
   as run in a job that runs `node tools/factory/gate.mjs --job <job>`, so a new gate needs no edit of ci.yml (FD-024);
8. a gate that exists says in `fix` how to fix the cause when it fails, and the fix never recommends getting past the
   gate (skipping, disabling, ignoring or relaxing it) except to forbid it after "never" (factory/DECISIONS.md FD-007);
9. no command holds ^: the factory runs a gate's command as written, and cmd.exe on Windows drops it, so HEAD^1 becomes
   HEAD1 (FD-008). HEAD~1 names the same commit.
"""
import json
import re
import sys
from pathlib import Path

import yaml
sys.path.insert(0, str(Path(__file__).resolve().parent / "tasks"))
import load as backlog  # noqa: E402  the shared loader for docs/product/tasks/
sys.path.insert(0, str(Path(__file__).resolve().parent))
import catalogue  # noqa: E402  one file per gate, rule and decision (FD-010)

ROOT = Path(__file__).resolve().parent.parent
OUTPUT = Path("docs/testing/QUALITY_GATES.md")
INFRA = Path("docs/testing/TEST_INFRASTRUCTURE.md")

REQUIRED = ("id", "gate", "tool", "command", "when", "blocking", "owner", "status", "proof", "source")
OPTIONAL = ("replacedBy", "note", "ci_job", "ci_step", "fix")
WORKFLOW = Path(".github/workflows/ci.yml")
WHEN = ("hook", "pr", "merge", "nightly", "weekly", "monthly", "release", "deploy", "stageGate")
WHEN_LABEL = {
    "hook": "hook", "pr": "pull request", "merge": "merge", "nightly": "nightly", "weekly": "weekly",
    "monthly": "monthly", "release": "release", "deploy": "deploy", "stageGate": "stage gate",
}
STATUS = ("exists", "planned")
BLOCKING = ("yes", "no")
ID = re.compile(r"^G-\d{3}$")
TASK_ID = backlog.ID_RE
PATH_TOKEN = re.compile(r"^(?:tools|tests|\.githooks|\.github|docs)/[\w./-]+$")


DECISION_ID = re.compile(r"^FD-\d{3}$")
BYPASS = re.compile(r"\b(?:skip|disable|ignore|relax|suppress|bypass|exempt|allowlist)|--no-verify|biome-ignore|ts-ignore", re.I)
NEVER = re.compile(r"\bnever\b[^.;]*", re.I)


def fix_errors(fix) -> list[str]:
    """What is wrong with an existing gate's fix: missing, or advice that gets past the gate instead of fixing the cause."""
    if not isinstance(fix, str) or not fix.strip():
        return ["needs fix: how to fix the cause when the gate fails (FD-007)"]
    if BYPASS.search(NEVER.sub("", fix)):
        return ["fix recommends getting past the gate; say how to fix the cause, and forbid a bypass only after never (FD-007)"]
    return []


def task_ids(root: Path) -> set[str]:
    return backlog.task_ids(root) if (root / backlog.BACKLOG).is_dir() else set()


def decision_ids(root: Path) -> set[str]:
    return catalogue.decision_ids(root)


def load(root: Path) -> list[dict]:
    return catalogue.gates(root)


def check_gates(gates: list[dict], root: Path, require_installed: bool = False) -> list[str]:
    errors: list[str] = []
    tasks = task_ids(root)
    decisions = decision_ids(root)
    seen: set[str] = set()
    ids = {g.get("id") for g in gates if isinstance(g, dict)}
    for index, gate in enumerate(gates):
        label = gate.get("id", f"entry {index}") if isinstance(gate, dict) else f"entry {index}"
        if not isinstance(gate, dict):
            errors.append(f"{label}: not a mapping")
            continue
        for key in REQUIRED:
            if key not in gate or gate[key] in (None, "", []):
                errors.append(f"{label}: missing {key}")
        for key in gate:
            if key not in REQUIRED + OPTIONAL:
                errors.append(f"{label}: unknown field {key}")
        if "^" in str(gate.get("command", "")):
            errors.append(f"{label}: cmd.exe drops ^ from a command on Windows; write HEAD~1 for HEAD^1 (FD-008)")
        source = str(gate.get("source") or "")
        if source and ("\\" in source or not (root / source).is_file()):
            errors.append(f"{label}: source {source} is not a repository file path with forward slashes")
        gid = gate.get("id", "")
        if not ID.match(str(gid)):
            errors.append(f"{label}: id must look like G-001")
        elif gid in seen:
            errors.append(f"{label}: duplicate id")
        seen.add(str(gid))
        when = gate.get("when")
        if not isinstance(when, list) or not when or any(w not in WHEN for w in when):
            errors.append(f"{label}: when must be a non-empty list of {', '.join(WHEN)}")
        if gate.get("status") not in STATUS:
            errors.append(f"{label}: status must be one of {', '.join(STATUS)}")
        if gate.get("blocking") not in BLOCKING:
            errors.append(f'{label}: blocking must be the string "yes" or "no" (quote it in YAML)')
        if gate.get("blocking") == "no" and not gate.get("note"):
            errors.append(f"{label}: a gate that does not block needs a note saying why")
        owner = str(gate.get("owner", ""))
        if DECISION_ID.match(owner):
            if owner not in decisions:
                errors.append(f"{label}: owner {owner} is not a decision in factory/decisions/")
        elif not TASK_ID.match(owner):
            errors.append(f"{label}: owner {owner!r} is not a task id or a factory decision")
        elif owner not in tasks:
            errors.append(f"{label}: owner {owner} is not a task in docs/product/tasks/")
        if gate.get("status") == "exists":
            errors += [f"{label}: {e}" for e in fix_errors(gate.get("fix"))]
            command = str(gate.get("command", ""))
            paths = [t for t in command.split() if PATH_TOKEN.match(t)]
            pnpm = pnpm_heads(command)
            errors += [f"{label}: {e}" for e in pnpm_errors(pnpm, root, require_installed)]
            if not paths and not pnpm:
                errors.append(f"{label}: status exists but the command names no file in the repository")
            for token in paths:
                if not (root / token).exists():
                    errors.append(f"{label}: {token} does not exist")
        replaced = gate.get("replacedBy")
        if replaced is not None and replaced not in ids:
            errors.append(f"{label}: replacedBy {replaced} is not a gate")
    return errors


def pnpm_heads(command: str) -> list[str]:
    """The `pnpm <script>` and `pnpm exec <tool>` heads of each `&&` part of a command, in order."""
    heads = []
    for part in command.split("&&"):
        words = part.split()
        if words[:1] == ["pnpm"] and len(words) > 1:
            heads.append(" ".join(words[:3] if words[1] == "exec" and len(words) > 2 else words[:2]))
    return heads


def runs_head(runs: str, head: str) -> bool:
    """True when some command in the run text starts with the head's exact words: `pnpm lint` is not run by
    `pnpm lint:strict`, and a head inside `echo "pnpm knip"` is not run at all."""
    want = head.split()
    for command in re.split(r"&&|\|\||[;|\n]", runs):
        if command.split()[: len(want)] == want:
            return True
    return False


DEFERRED: list[str] = []


def installed_bins(root: Path, deps: dict) -> set[str] | None:
    """Command names that the installed root dependencies declare in their `bin` field; None when not installed."""
    modules = root / "node_modules"
    if not modules.is_dir():
        return None
    bins: set[str] = set()
    for name in deps:
        try:
            manifest = json.loads((modules / name / "package.json").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        declared = manifest.get("bin")
        if isinstance(declared, str):
            bins.add(str(manifest.get("name", name)).split("/")[-1])
        elif isinstance(declared, dict):
            bins.update(declared)
    return bins


def pnpm_errors(heads: list[str], root: Path, require_installed: bool = False) -> list[str]:
    """A pnpm head resolves when its script is in the root package.json, or its tool is a root dependency's name or
    a command that a root dependency declares (`pnpm exec tsc` comes from the `typescript` package's `bin`)."""
    if not heads:
        return []
    try:
        manifest = json.loads((root / "package.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return [f"{heads[0]} needs a root package.json"]
    scripts = manifest.get("scripts", {})
    deps = {**manifest.get("dependencies", {}), **manifest.get("devDependencies", {})}
    errors = []
    bins: set[str] | None | bool = False
    for head in heads:
        words = head.split()
        if words[1] == "exec":
            tool = words[2]
            if any(name == tool or name.endswith(f"/{tool}") for name in deps):
                continue
            if bins is False:
                bins = installed_bins(root, deps)
            if bins is None and require_installed:
                errors.append(f"{head}: node_modules is missing, so {tool} cannot be resolved; run pnpm install first")
            elif bins is None:
                DEFERRED.append(head)
            elif tool not in bins:
                errors.append(f"{head}: {tool} is neither a root dependency nor a command one of them declares")
        elif words[1] not in scripts:
            errors.append(f"{head}: the root package.json has no script {words[1]}")
    return errors


def in_pnpm_test(token: str) -> bool:
    """True for a test file `pnpm test` runs: every tests/**/*.test.mjs except stryker.test.mjs, and every
    tools/**/test_*.py (STEPS in tools/test/run-tests.mjs, which tests/test-stack/pnpm-test.test.mjs holds to this)."""
    name = token.rsplit("/", 1)[-1]
    if token.startswith("tests/"):
        return name.endswith(".test.mjs") and name != "stryker.test.mjs"
    return token.startswith("tools/") and name.startswith("test_") and name.endswith(".py")


def catalogue_step_errors(gate: dict, job: str, runs: str) -> list[str]:
    """What keeps a gate that CI takes from the catalogue from running there (FD-024)."""
    step = f"node tools/factory/gate.mjs --job {job}"
    if gate["ci_step"] != "catalogue":
        return ["ci_step is 'catalogue' or left out"]
    if "pr" not in (gate.get("when") or []):
        return ["ci_step: catalogue is for a gate whose when includes pr"]
    # a line of its own: followed by `|| true` or in a pipe, a failed gate would not fail the step (FD-024)
    return [] if step in [line.strip() for line in runs.splitlines()] else [f"ci_job {job} does not run `{step}` as a line of its own"]


def check_ci(gates: list[dict], root: Path) -> list[str]:
    """Every existing pull-request gate runs in CI, in a job the required `gates` job waits for. A blocking gate
    that runs as a git hook counts too: a hook can be skipped locally, so CI must repeat it."""
    jobs = yaml.safe_load((root / WORKFLOW).read_text(encoding="utf-8")).get("jobs", {})
    needs = jobs.get("gates", {}).get("needs", [])
    errors = [f"{WORKFLOW.as_posix()}: the gates job needs {n}, which is not a job" for n in needs if n not in jobs]
    for gate in gates:
        label, job = gate.get("id"), gate.get("ci_job")
        when = set(gate.get("when") or [])
        on_pr = bool({"pr", "merge"} & when) or ("hook" in when and str(gate.get("blocking")) == "yes")
        if gate.get("status") != "exists":
            if job:
                errors.append(f"{label}: a planned gate does not run in CI yet, so it names no ci_job")
            continue
        if not on_pr:
            continue
        if not job:
            errors.append(f"{label}: exists and runs on pull requests, so it needs ci_job (a job in {WORKFLOW.as_posix()})")
            continue
        if job not in jobs:
            errors.append(f"{label}: ci_job {job} is not a job in {WORKFLOW.as_posix()}")
            continue
        if job != "gates" and job not in needs:
            errors.append(f"{label}: ci_job {job} is not required by the gates job")
        runs = "\n".join(str(step.get("run", "")) for step in jobs[job].get("steps", []))
        if "ci_step" in gate:
            errors += [f"{label}: {e}" for e in catalogue_step_errors(gate, job, runs)]
            continue
        # with a filter, `pnpm test -- <name>` runs only Vitest (tools/test/run-tests.mjs, FD-015)
        all_tests = any(c.split() == ["pnpm", "test"] for c in re.split(r"&&|\|\||[;|\n]", runs))
        for token in str(gate.get("command", "")).split():
            if all_tests and in_pnpm_test(token):
                continue
            if PATH_TOKEN.match(token) and token != WORKFLOW.as_posix() and token not in runs:
                errors.append(f"{label}: ci_job {job} does not run {token}")
        for head in pnpm_heads(str(gate.get("command", ""))):
            # pnpm test's Vitest run holds the coverage floors too (STEPS in tools/test/run-tests.mjs, FD-018)
            if all_tests and head == "pnpm test:coverage":
                continue
            if not runs_head(runs, head):
                errors.append(f"{label}: ci_job {job} does not run {head}")
    return errors


def infra_commands(root: Path) -> set[str]:
    text = (root / INFRA).read_text(encoding="utf-8")
    section = text.split("## 1. Command contracts", 1)[1].split("\n## ", 1)[0]
    found = set()
    for line in section.splitlines():
        match = re.match(r"^\|\s*`(pnpm [^`]+)`\s*\|", line)
        if match:
            found.add(match.group(1))
    return found


def check_infra(gates: list[dict], root: Path) -> list[str]:
    commands = " \n".join(str(g.get("command", "")) + " " + str(g.get("tool", "")) for g in gates)
    errors = []
    for command in sorted(infra_commands(root)):
        if command not in commands:
            errors.append(f"{INFRA}: command `{command}` is not in the gate catalogue")
    return errors


def render(gates: list[dict]) -> str:
    lines = [
        "# Quality gates",
        "",
        "Built from [gates/](gates/), one file per gate, by `python3 -I tools/build_views.py`. It is not committed: "
        "edit the gate's file, never this table (factory/decisions/FD-010.md).",
        "",
        "Stage: `[0]`. One table of every automated check: what it protects, the tool that decides, when it runs, whether it blocks, "
        "and the task that owns it. **Status `exists`** means the command runs from the repository today; **`planned`** means the owning "
        "task builds it, and until then the check is not enforced. Gate status is not evidence that a gate works: the Proof column names "
        "the failing fixture or acceptance check that shows it can fail, and a planned gate has not been run.",
        "",
        "When a gate runs: **hook** (local git hook), **pull request** (required status check), **nightly** and **weekly** (scheduled), "
        "**monthly** (drill), **release** (release job), **deploy** (deploy agent), **stage gate** (before a stage is declared done).",
        "",
        "| ID | Gate | Tool | Command | Runs | Blocks | Owner | Status | Proof | Fix |",
        "|---|---|---|---|---|---|---|---|---|---|",
    ]
    for gate in gates:
        runs = ", ".join(WHEN_LABEL[w] for w in gate["when"])
        blocks = "yes" if gate["blocking"] == "yes" else "no (" + str(gate["note"]) + ")"
        gate_text = gate["gate"] + (f" (replaced by {gate['replacedBy']})" if gate.get("replacedBy") else "")
        cells = [gate["id"], gate_text, gate["tool"], f"`{gate['command']}`", runs, blocks, gate["owner"], gate["status"], gate["proof"], gate.get("fix", "")]
        lines.append("| " + " | ".join(str(c).replace("|", "\\|") for c in cells) + " |")
    total = len(gates)
    exists = sum(1 for g in gates if g["status"] == "exists")
    blocking = sum(1 for g in gates if g["blocking"] == "yes")
    lines += [
        "",
        f"{total} gates; {blocking} block; {exists} exist today and {total - exists} are planned.",
        "",
        "## Rules",
        "1. A new check is a new file in gates/. A check that is not in the catalogue is not a gate and may not be cited as one.",
        "2. A gate may be made advisory only with a note that says why and an owner task that makes it blocking; it is never silently skipped.",
        "3. A command that cannot run (missing tool or service) fails with a message; it does not pass (TEST_INFRASTRUCTURE.md section 1).",
        "4. The aggregate pull-request job (`gates`, G-057) waits for every job that runs an existing pull-request gate, and the ruleset on main "
        "(.github/rulesets/main.json) requires it. `ci_job` in the YAML names that job, and check_gates.py fails if it does not run the command.",
        "5. The pull-request job order follows TEST_INFRASTRUCTURE.md section 5; the hook-time gates run the same commands on staged files.",
        "",
    ]
    return "\n".join(lines)


def main(argv: list[str]) -> int:
    write = "--write" in argv
    DEFERRED.clear()
    gates = load(ROOT)
    errors = check_gates(gates, ROOT, "--require-installed" in argv) + check_infra(gates, ROOT) + check_ci(gates, ROOT)
    if DEFERRED:
        print(f"note: {len(DEFERRED)} pnpm exec command(s) need node_modules to resolve; the workspace-gate job checks them: "
              + ", ".join(sorted(set(DEFERRED))))
    if errors:
        for error in errors:
            print(f"ERROR {error}")
        print(f"{len(errors)} error(s)")
        return 1
    text = render(gates)
    target = ROOT / OUTPUT
    if write:
        target.write_text(text, encoding="utf-8", newline="\n")
        print(f"wrote {OUTPUT} ({len(gates)} gates)")
        return 0
    print(f"quality gates OK: {len(gates)} gates")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
