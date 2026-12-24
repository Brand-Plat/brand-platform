# Backlog

The only backlog, all stages: one file per task, named by its id, such as `T0-001.yaml` (factory/decisions/FD-013.md). Edit the task's file; `docs/product/TASKS.md` and `docs/process/current-status.md` are views built from this folder (`python3 -I tools/build_views.py`), never committed.

Schema and rules: `tools/tasks/load.py`. Checks: `python3 -I tools/tasks/check.py` (G-064). The next task: `python3 -I tools/tasks/next.py`.
