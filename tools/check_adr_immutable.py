"""Accepted ADRs are immutable: their Context, Decision and Consequences sections never change.
A change of mind is a new ADR that supersedes the old one; only the old ADR's header may change.
Historical records (docs/process/authority.md, class historical) are append-only: an existing file only
grows at its end, and is never rewritten or deleted.
Run: python3 -I tools/check_adr_immutable.py --base origin/main"""

import argparse, fnmatch, re, subprocess, sys

FROZEN = ("Context", "Decision", "Consequences")
AUTHORITY = "docs/process/authority.md"


def git(*args):
    return subprocess.run(["git", *args], capture_output=True, text=True, encoding="utf-8")


def sections(text):
    """Map each frozen '## ' heading to its body, whitespace-normalised."""
    out, name, buf = {}, None, []
    for line in text.splitlines() + ["## end"]:
        m = re.match(r"## (.+?)\s*$", line)
        if m:
            if name in FROZEN:
                out[name] = " ".join(" ".join(buf).split())
            name, buf = m.group(1), []
        else:
            buf.append(line)
    return out


def historical_patterns(text):
    return re.findall(r"^\| `([^`]+)` \| historical \|$", text, re.M)


def check_historical(base):
    authority = git("show", f"{base}:{AUTHORITY}")
    if authority.returncode != 0:
        return []
    patterns = historical_patterns(authority.stdout)
    listed = git("ls-tree", "-r", "--name-only", base, "docs/").stdout.split()
    errs = []
    for path in listed:
        if not any(fnmatch.fnmatchcase(path, p) for p in patterns):
            continue
        old = git("show", f"{base}:{path}").stdout.rstrip("\n")
        new = git("show", f"HEAD:{path}")
        if new.returncode != 0:
            errs.append(f"{path}: a historical record was deleted or renamed")
        elif not new.stdout.startswith(old):
            errs.append(f"{path}: a historical record changed; it is append-only, so add a new entry at the end")
    return errs


def check(base):
    listed = git("ls-tree", "-r", "--name-only", base, "docs/adr/")
    if listed.returncode != 0:
        return [f"cannot read base {base}: {listed.stderr.strip()}"]
    errs = []
    for path in listed.stdout.split():
        if not re.match(r"docs/adr/\d{4}-.+\.md$", path):
            continue
        old = git("show", f"{base}:{path}").stdout
        if not re.search(r"^- \*\*Status:\*\* Accepted|^Status: Accepted", old, re.M):
            continue
        new = git("show", f"HEAD:{path}")
        if new.returncode != 0:
            errs.append(f"{path}: accepted ADR was deleted or renamed")
            continue
        before, after = sections(old), sections(new.stdout)
        for name in FROZEN:
            if before.get(name) != after.get(name):
                errs.append(f"{path}: section '## {name}' of an accepted ADR changed; write a superseding ADR")
    return errs


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", required=True, help="git ref to compare against, e.g. origin/main")
    base = ap.parse_args().base
    errs = check(base) + check_historical(base)
    print("\n".join(errs) if errs else "accepted ADRs and historical records unchanged")
    sys.exit(1 if errs else 0)
