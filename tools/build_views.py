"""Builds the views generated from the catalogues and the backlog. They are not committed (factory/decisions/FD-010.md):
two pull requests that each change a view's source would otherwise also conflict on the view.

    python3 -I tools/build_views.py

The session-start hook runs this, so every agent session has the views; CI runs it to prove each one builds.
"""
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

VIEWS = {
    "docs/testing/QUALITY_GATES.md": ("tools/check_gates.py", "--write"),
    "docs/process/rule-register.md": ("tools/check_rules.py", "--write"),
    "docs/product/TASKS.md": ("tools/tasks/render.py",),
    "docs/process/current-status.md": ("tools/tasks/render.py",),
    "docs/product/TRACEABILITY.md": ("tools/trace_seed.py",),
}


def main() -> int:
    failed = []
    for command in dict.fromkeys(VIEWS.values()):
        out = subprocess.run([sys.executable, "-I", *command], cwd=ROOT, capture_output=True, text=True)
        if out.returncode:
            failed.append(f"{' '.join(command)} exited {out.returncode}:\n{(out.stdout + out.stderr).strip()}")
    if failed:
        print("\n".join(failed), file=sys.stderr)
        return 1
    print(f"views built: {', '.join(VIEWS)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
