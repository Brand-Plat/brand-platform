"""Validate docs/product/tasks.yaml: schema, unique ids, known dependencies, no cycles, no task done while
a dependency is not, generated files that match the backlog, and, for the current stage (docs/STAGES.md),
the Definition of Ready (docs/process/PLANNING_METHOD.md item 8), no dependency on a later stage, one exit
task that every other open task leads to, and back-office screens owned by their register stage.
Run: python3 -I tools/tasks/check.py
     python3 -I tools/tasks/check.py --stage 0 --ready   another stage, and print its critical path"""

import pathlib, re, sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import load, render  # noqa: E402


STAGE_ORDER = {s: i for i, s in enumerate(load.STAGES)}
# Definition of Ready (PLANNING_METHOD.md item 8), checked on every run for the current stage: every open row of every
# kind, has an owner and an approver (its own or the backlog defaults), acceptance, and a verification that
# can be carried out: a command in backticks, or a `Human:` step that says who checks what and where it is
# recorded. Tasks also need requirements, except a task that builds quality gates, whose requirements are in
# docs/testing/quality-gates.yaml (gate owner). External items need an owner of their own and a needed_by.
# UI status applies only to tasks that touch a screen, which the backlog cannot tell, so it is not checked.
def gate_owners(root):
    yaml = load.require_yaml()

    gates = yaml.safe_load((pathlib.Path(root) / "docs/testing/quality-gates.yaml").read_text(encoding="utf-8"))["gates"]
    return {g["owner"] for g in gates}


MAX_REQUIREMENTS = 6
# A verification command needs the task that creates it: run nothing before it exists.
PNPM_FLAGS = r"(?:(?:-r|--recursive|-w|--workspace-root|(?:--filter|-F|-C|--dir)[ =]\S+)\s+)*"
HARNESS = (
    (re.compile(r"(?:^|[\s;&|(])pnpm\s"), "T0-010", "the pnpm workspace"),
    (re.compile(r"(?:^|[\s;&|(])pnpm\s+" + PNPM_FLAGS + r"(?:(?:run\s+" + PNPM_FLAGS + r"|(?:exec\s+)?turbo\s+(?:run\s+)?)?test\b|vitest\b|exec\s+vitest\b)"), "T0-027", "the test stack"),
)
BACKTICKED = re.compile(r"`([^`]+)`")


def ancestors(index, task_id):
    seen, todo = set(), list(index[task_id]["depends"])
    while todo:
        d = todo.pop()
        if d not in seen and d in index:
            seen.add(d)
            todo += index[d]["depends"]
    return seen


IMPLEMENTATION_READY = ("0", "A")  # docs/STAGES.md rule 5: these stages are planned to the task
MERGE_NOTE = re.compile(r"it must merge before (.+?), which depends? on it", re.I)


def note_errors(tasks):
    """A depends_note that lists the tasks waiting for this one lists exactly them, so it cannot go stale."""
    waiting = {}
    for t in tasks:
        for d in t["depends"]:
            waiting.setdefault(d, set()).add(t["id"])
    errs = []
    for t in tasks:
        m = MERGE_NOTE.search(str(t.get("depends_note") or ""))
        if m and set(re.findall(r"\b[A-Z0-9]+-\d{3}\b", m.group(1))) != waiting.get(t["id"], set()):
            want = ", ".join(sorted(waiting.get(t["id"], set()))) or "no task"
            errs.append(f"{t['id']}: depends_note lists the tasks that wait for it, but they are {want}")
    return errs


def exit_errors(tasks, stage):
    """The stage ends with one exit task: every other open task or spike of the stage leads to it."""
    open_rows = [t for t in tasks if str(t["stage"]) == stage and t["kind"] in ("task", "spike")
                 and t["status"] not in ("done", "retired")]
    needed = {d for t in open_rows for d in t["depends"]}
    sinks = sorted(t["id"] for t in open_rows if t["id"] not in needed)
    if len(sinks) <= 1:
        return []
    return [f"stage {stage} has {len(sinks)} tasks nothing depends on ({', '.join(sinks)}); "
            "the exit task must depend on every other task of the stage"]


def screens(root="."):
    """Back-office screen id -> the stages it is tagged for, in order (docs/ux/BACKOFFICE_SCREENS.md)."""
    path = pathlib.Path(root) / "docs/ux/BACKOFFICE_SCREENS.md"
    if not path.exists():
        return {}
    text = path.read_text(encoding="utf-8")
    rows = re.findall(r"^\| (BO-\d{3}) \|.*\| ([0A-E](?: / [0A-E])*) \|\s*$", text, re.M)
    listed = re.findall(r"^\| (BO-\d{3}) \|", text, re.M)
    if len(rows) != len(listed):
        unread = sorted(set(listed) - {bo for bo, _ in rows})
        raise ValueError(f"docs/ux/BACKOFFICE_SCREENS.md: cannot read the stage of {', '.join(unread)}")
    return {bo: tags.split(" / ") for bo, tags in rows}


def screen_errors(tasks, stage, register):
    """A task claims only screens tagged for its stage; every screen first tagged for this stage is claimed."""
    errs, claimed = [], set()
    for t in tasks:
        if t["status"] == "retired":
            continue
        for bo in (r for r in load.expand_requirements(t.get("requirements")) if r.startswith("BO-")):
            if bo not in register:
                errs.append(f"{t['id']}: {bo} is not in docs/ux/BACKOFFICE_SCREENS.md")
            elif str(t["stage"]) not in register[bo]:
                errs.append(f"{t['id']}: {bo} is tagged {' / '.join(register[bo])}, not stage {t['stage']}")
            elif str(t["stage"]) == stage:
                claimed.add(bo)
    for bo, tags in sorted(register.items()):
        if tags[0] == stage and bo not in claimed:
            errs.append(f"{bo}: first tagged for stage {stage}, but no stage {stage} task lists it in its requirements")
    return errs
COMMAND = re.compile(r"`(?:pnpm|python3?|node|bash|sh|docker|psql|gh|git|uv)\s[^`]+`")


def runnable(verification):
    """A verification someone can carry out: a command in backticks that starts with a known runner, or a
    `Human:` step of at least five words saying who checks what."""
    text = str(verification or "").strip()
    if COMMAND.search(text):
        return True
    return text.lower().startswith("human:") and len(text[6:].split()) >= 5


def readiness(tasks, stage, owners=frozenset()):
    index = load.by_id(tasks)
    errs = []
    for t in tasks:
        if str(t["stage"]) != stage or t["status"] in ("done", "retired"):
            continue
        for d in t["depends"]:
            if STAGE_ORDER[str(index[d]["stage"])] > STAGE_ORDER[stage]:
                errs.append(f"{t['id']}: depends on {d}, which is in the later stage {index[d]['stage']}")
        missing = [role for role in ("owner", "approver") if not t.get(role)]
        if not t.get("acceptance"):
            missing.append("acceptance")
        if t["kind"] == "external":
            if not t.get("needed_by"):
                missing.append("needed_by")
        else:
            if not runnable(t.get("verification")):
                missing.append("verification (a command in backticks, or a Human: step)")
        if t["kind"] == "task" and not t.get("requirements") and t["id"] not in owners:
            missing.append("requirements (or an owned quality gate)")
        if missing:
            errs.append(f"{t['id']}: not ready, missing {', '.join(missing)}")
        before = ancestors(index, t["id"])
        for pattern, provider, what in HARNESS:
            commands = BACKTICKED.findall(str(t.get("verification") or ""))
            if t["id"] != provider and provider in index and any(pattern.search(c) for c in commands) \
                    and provider not in before and t["id"] not in ancestors(index, provider):
                errs.append(f"{t['id']}: its verification needs {what}, so it must depend on {provider}")
        # size rule: one reviewable pull request; more requirements need a split or a recorded reason
        n = len(load.expand_requirements(t.get("requirements")))
        if n > MAX_REQUIREMENTS and not t.get("size_note"):
            errs.append(f"{t['id']}: {n} requirements is over {MAX_REQUIREMENTS}; split it or record a size_note")
    return errs


def critical_path(tasks, stage):
    index = load.by_id(tasks)
    members = {i for i, t in index.items() if str(t["stage"]) == stage}
    best = {}

    def longest(i):
        if i not in best:
            preds = [d for d in index[i]["depends"] if d in members]
            best[i] = max((longest(d) for d in preds), key=len, default=[]) + [i]
        return best[i]

    return max((longest(i) for i in sorted(members)), key=len, default=[])


def stage_errors(tasks, stage, root):
    """Readiness and screens for the current stage; one exit task for it and for every stage planned to the task."""
    exits = [e for s in dict.fromkeys((stage, *IMPLEMENTATION_READY)) for e in exit_errors(tasks, s)]
    return readiness(tasks, stage, gate_owners(root)) + exits + screen_errors(tasks, stage, screens(root))


def current_stage(root):
    """CURRENT_STAGE from docs/STAGES.md, or None when the file is absent (test fixtures)."""
    path = pathlib.Path(root) / "docs/STAGES.md"
    m = re.search(r"CURRENT_STAGE: ([0A-E])\b", path.read_text(encoding="utf-8")) if path.exists() else None
    return m.group(1) if m else None


def main(root=".", argv=()):
    try:
        tasks = load.load(root)
    except (OSError, ValueError) as e:
        print(e)
        return 1
    errs = load.validate(tasks) + load.doc_ref_errors(root, tasks) + note_errors(tasks)
    if not errs:
        errs = render.stale(root, tasks)
    # the Definition of Ready holds for the current stage on every run, so CI enforces it
    stage = argv[argv.index("--stage") + 1] if "--stage" in argv else current_stage(root)
    if not errs and stage is not None:
        errs = stage_errors(tasks, stage, root)
        if "--ready" in argv:
            print(f"critical path, stage {stage}: {' -> '.join(critical_path(tasks, stage))}")
    print("\n".join(errs) if errs else f"tasks OK: {len(tasks)} tasks")
    return 1 if errs else 0


if __name__ == "__main__":
    sys.exit(main(".", sys.argv[1:]))
