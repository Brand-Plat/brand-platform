#!/usr/bin/env python3
"""Applied migrations are never edited (docs/architecture/MIGRATIONS.md rule 1, G-074). Standard library only.

    python3 -I tools/check_applied_migrations.py --base origin/main

A migration is applied once it is on the base branch: merging applies it to staging. Any change since the merge
base to a migration file that already exists on the base fails: an edit, a deletion or a rename. A new migration
is fine. Rollback is a new forward migration.
"""
import argparse
import re
import subprocess
import sys

MIGRATION = re.compile(r"^packages/[\w-]+/migrations/[^/]+\.sql$")


def changed(base: str, cwd: str | None = None) -> list[tuple[str, str]]:
    """(status letter, path on the base) for every file changed since the merge base."""
    out = subprocess.run(["git", "diff", "--name-status", "--find-renames", f"{base}...HEAD"],
                         capture_output=True, text=True, check=True, cwd=cwd).stdout
    rows = []
    for line in out.splitlines():
        parts = line.split("\t")
        if len(parts) >= 2:
            rows.append((parts[0][0], parts[1]))
    return rows


def problems(rows: list[tuple[str, str]]) -> list[str]:
    verbs = {"M": "edits", "D": "deletes", "R": "renames", "T": "changes the type of"}
    return [f"{path}: the change {verbs[status]} an applied migration; write a new forward migration instead"
            for status, path in rows if status in verbs and MIGRATION.match(path)]


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--base", required=True)
    args = parser.parse_args(argv)
    found = problems(changed(args.base))
    for p in found:
        print(f"ERROR {p}")
    print(f"applied migrations: {len(found)} edited" if found else "applied migrations: none edited")
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
