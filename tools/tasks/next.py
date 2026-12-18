"""Print exactly one next task from docs/product/tasks.yaml.

A task is ready when its status is planned or ready, its kind is not external (external items are human
actions), its stage is the current stage (docs/STAGES.md), and every dependency is done or retired.
Every ready task's dependencies are finished, so the depth of work below it says nothing about its order.
Tie-break, so the answer is deterministic: longest critical path (longest chain of unfinished tasks waiting on it),
then the most unfinished tasks waiting on it directly or through others, then id.
Run: python3 -I tools/tasks/next.py   (exit 1 when nothing is ready; it then names the work in progress)"""

import functools, pathlib, re, sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import load  # noqa: E402

DONE = ("done", "retired")


def current_stage(root="."):
    m = re.search(r"CURRENT_STAGE: (\w+)", (pathlib.Path(root) / "docs/STAGES.md").read_text(encoding="utf-8"))
    return m.group(1) if m else "0"


def ranking(tasks):
    index = load.by_id(tasks)
    waiting = {i: [] for i in index}
    for t in tasks:
        if t["status"] not in DONE:
            for d in t["depends"]:
                waiting[d].append(t["id"])

    @functools.cache
    def critical(i):
        return 1 + max((critical(w) for w in waiting[i]), default=0)

    @functools.cache
    def blocked(i):
        return frozenset(waiting[i]).union(*(blocked(w) for w in waiting[i]))

    return lambda t: (-critical(t["id"]), -len(blocked(t["id"])), t["id"])


def ready(tasks, stage):
    index = load.by_id(tasks)
    return [t for t in tasks
            if t["status"] in ("planned", "ready") and t["kind"] != "external" and str(t["stage"]) == stage
            and all(index[d]["status"] in DONE for d in t["depends"])]


def pick(tasks, stage):
    candidates = ready(tasks, stage)
    return min(candidates, key=ranking(tasks)) if candidates else None


def main(root="."):
    # Task titles use characters such as "→"; a Windows console's default code page cannot encode them.
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    tasks = load.load(root)
    errs = load.validate(tasks)
    if errs:
        print("backlog invalid; run tools/tasks/check.py", file=sys.stderr)
        return 2
    t = pick(tasks, current_stage(root))
    if t:
        print(f"{t['id']}  {t['title']}")
        return 0
    busy = [f"{x['id']} ({x['status']})" for x in tasks if x["status"] in ("claimed", "in_review")]
    print("no task is ready" + (f"; in progress: {', '.join(busy)}" if busy else ""))
    return 1


if __name__ == "__main__":
    sys.exit(main())
