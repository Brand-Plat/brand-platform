"""Validate docs/product/tasks.yaml: schema, unique ids, known dependencies, no cycles, no task done while
a dependency is not, and generated files that match the backlog.
Run: python3 -I tools/tasks/check.py
     python3 -I tools/tasks/check.py --stage 0 --ready   also: every task of the stage meets the Definition of
     Ready (docs/process/PLANNING_METHOD.md item 8), no task depends on a later stage; prints the critical path"""

import pathlib, sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import load, render  # noqa: E402


STAGE_ORDER = {s: i for i, s in enumerate(load.STAGES)}
# Definition of Ready (PLANNING_METHOD.md item 8): requirement ids, acceptance, dependencies, verification.
# Two fields can be derived rather than written twice:
# - a task that builds quality gates has its requirements in docs/testing/quality-gates.yaml (gate owner);
# - a task with requirement ids is verified by their cases in each module's TESTS.md, which
#   tools/check_docs.py check 4 guarantees exist.
# UI status applies only to tasks that touch a screen, which the backlog cannot tell, so it is not checked.
def gate_owners(root):
    import yaml

    gates = yaml.safe_load((pathlib.Path(root) / "docs/testing/quality-gates.yaml").read_text(encoding="utf-8"))["gates"]
    return {g["owner"] for g in gates}


MAX_REQUIREMENTS = 6


def readiness(tasks, stage, owners=frozenset()):
    index = load.by_id(tasks)
    errs = []
    for t in tasks:
        if str(t["stage"]) != stage or t["status"] in ("done", "retired"):
            continue
        for d in t["depends"]:
            if STAGE_ORDER[str(index[d]["stage"])] > STAGE_ORDER[stage]:
                errs.append(f"{t['id']}: depends on {d}, which is in the later stage {index[d]['stage']}")
        if t["kind"] != "task":
            continue
        missing = []
        if not t.get("requirements") and t["id"] not in owners:
            missing.append("requirements (or an owned quality gate)")
        if not t.get("acceptance"):
            missing.append("acceptance")
        # only requirement ids carry TESTS.md cases; a document-section link is not verification
        if not t.get("verification") and not load.expand_requirements(t.get("requirements")):
            missing.append("verification")
        if missing:
            errs.append(f"{t['id']}: not ready, missing {', '.join(missing)}")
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


def main(root=".", argv=()):
    try:
        tasks = load.load(root)
    except (OSError, ValueError) as e:
        print(e)
        return 1
    errs = load.validate(tasks) + load.doc_ref_errors(root, tasks)
    if not errs:
        errs = render.stale(root, tasks)
    if not errs and "--ready" in argv:
        stage = argv[argv.index("--stage") + 1] if "--stage" in argv else "0"
        errs = readiness(tasks, stage, gate_owners(root))
        print(f"critical path, stage {stage}: {' -> '.join(critical_path(tasks, stage))}")
    print("\n".join(errs) if errs else f"tasks OK: {len(tasks)} tasks")
    return 1 if errs else 0


if __name__ == "__main__":
    sys.exit(main(".", sys.argv[1:]))
