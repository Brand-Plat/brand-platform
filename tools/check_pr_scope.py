#!/usr/bin/env python3
"""Pull-request scope rules for money, authentication and security code (G-065). Standard library only.

    python3 -I tools/check_pr_scope.py --base origin/main --pr-body FILE
    python3 -I tools/check_pr_scope.py --paths a b c --pr-body FILE     # for tests and dry runs

For the modules in SENSITIVE (docs/process/AGENT_OPERATING_MANUAL.md, "Money, authentication and security"):
1. Two pull requests. The tests and spec merge first; the pull request that changes the module's code may not
   also change its tests, SPEC.md or TESTS.md.
2. Independent review. A pull request that touches the module's code, tests or spec declares
   `Built-by: <provider>` and `Reviewed-by: <provider>` in its body, with two different providers, or with one
   provider and `Review-context: none`: the reviewer was a fresh agent session given no context from the build
   (founder decision, 2026-12-17). Such a change is always deep, so the factory always reviews it (factory/DECISIONS.md item 8).
"""
import argparse
import re
import subprocess
import sys
from pathlib import Path

SENSITIVE = ("identity", "permissions", "privacy", "payments", "ledger", "invoicing", "stored-value", "checkout", "orders", "returns", "attribution")
# money and VAT arithmetic, fiscal numbering and the database schema every sensitive module relies on
SHARED = ("packages/domain-et/", "packages/fiscal/", "packages/db/migrations/")
PROVIDERS = ("anthropic", "openai", "google", "human")
TEST = re.compile(r"(^|/)(__tests__|tests?)/|\.(test|spec)\.[cm]?[jt]sx?$|\.test\.sql$")


def area(path: str) -> str | None:
    """The sensitive module a path belongs to, or None."""
    for prefix in SHARED:
        if path.startswith(prefix):
            return prefix.rstrip("/")
    m = re.match(r"(?:apps/server/src/modules|docs/modules)/([\w-]+)/", path)
    return m.group(1) if m and m.group(1) in SENSITIVE else None


def is_guard(path: str) -> bool:
    """Tests, SPEC.md and TESTS.md: what the implementation is checked against."""
    return bool(TEST.search(path)) or path.startswith("docs/modules/") and path.rsplit("/", 1)[-1] in ("SPEC.md", "TESTS.md")


def is_code(path: str) -> bool:
    return not is_guard(path) and not path.startswith("docs/")


def trailers(body: str) -> dict[str, str]:
    # GitHub's web editor saves the body with CRLF line endings
    body = body.replace("\r\n", "\n")
    found = {}
    for key in ("Built-by", "Reviewed-by"):
        m = re.search(rf"^{key}:[ \t]*(\S+)[ \t]*$", body, re.M | re.I)
        if m:
            found[key] = m.group(1).lower()
    # every Review-context line must say none; one line saying anything else cancels it
    contexts = re.findall(r"^Review-context:[ \t]*(.*?)[ \t]*$", body, re.M | re.I)
    if contexts:
        found["Review-context"] = "none" if all(c.lower() == "none" for c in contexts) else "other"
    return found


def check(paths: list[str], body: str) -> list[str]:
    errors = []
    touched: dict[str, dict[str, list[str]]] = {}
    for p in paths:
        a = area(p)
        if a:
            touched.setdefault(a, {"code": [], "guard": [], "docs": []})["code" if is_code(p) else "guard" if is_guard(p) else "docs"].append(p)
    for a, kinds in sorted(touched.items()):
        if kinds["code"] and kinds["guard"]:
            errors.append(
                f"{a}: this pull request changes both the code ({kinds['code'][0]}) and what checks it "
                f"({kinds['guard'][0]}). Merge the tests and spec in their own pull request first."
            )
    if touched:
        t = trailers(body)
        fresh = t.pop("Review-context", None) == "none"
        for key in ("Built-by", "Reviewed-by"):
            if key not in t:
                errors.append(f"money, authentication or security code changed ({', '.join(sorted(touched))}): add '{key}: <{'|'.join(PROVIDERS)}>' to the pull request body")
            elif t[key] not in PROVIDERS:
                errors.append(f"{key}: '{t[key]}' is not one of {', '.join(PROVIDERS)}")
        if len(t) == 2 and t["Built-by"] == t["Reviewed-by"] and t["Built-by"] != "human" and not fresh:
            errors.append(
                f"Built-by and Reviewed-by are both {t['Built-by']}: money, authentication and security changes are reviewed by a "
                "different provider, or by a fresh agent session with no context, declared as 'Review-context: none'"
            )
    return errors


def changed_paths(base: str) -> list[str]:
    out = subprocess.run(["git", "diff", "--name-only", f"{base}...HEAD"], capture_output=True, text=True, check=True)
    return [line for line in out.stdout.splitlines() if line]


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser()
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--base")
    source.add_argument("--paths", nargs="*")
    parser.add_argument("--pr-body", required=True)
    args = parser.parse_args(argv)
    paths = args.paths if args.paths is not None else changed_paths(args.base)
    errors = check(paths, Path(args.pr_body).read_text(encoding="utf-8"))
    for e in errors:
        print(f"pr-scope: {e}", file=sys.stderr)
    if not errors:
        print("pr scope OK")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
