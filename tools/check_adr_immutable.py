"""Accepted ADRs are immutable: their Context, Decision and Consequences sections never change.
A change of mind is a new ADR that supersedes the old one; only the old ADR's header may change.
Historical records (docs/process/authority.md, class historical) are append-only: an existing file only
grows at its end, and is never rewritten or deleted.
One exception, usable once: the pull request that appends the first founder-approved ADR reset entry to the
verification log may rewrite, delete and renumber accepted ADRs. Once that entry is on the base branch, no
later change can use it. Historical records stay append-only during the reset.
A second, narrower exception: a change that appends a founder entry "founder moves ADR-NNNN[, ADR-NNNN] out of
docs/adr" may delete exactly the accepted ADRs it names, for a decision that is not about the platform and moves
elsewhere. It may not rewrite any ADR, and an entry already on the base branch opens nothing.
Run: python3 -I tools/check_adr_immutable.py --base origin/main"""

import argparse, re, subprocess, sys

FROZEN = ("Context", "Decision", "Consequences")
AUTHORITY = "docs/process/authority.md"
LOG = "docs/testing/VERIFICATION_LOG.md"
MOVE = re.compile(r"^- \*\*\d{4}-\d{2}-\d{2} — founder moves (ADR-\d{4}(?:, ADR-\d{4})*) out of docs/adr\.\*\*", re.M)
RESET = re.compile(r"^- \*\*\d{4}-\d{2}-\d{2} — founder approves an ADR reset\.\*\*", re.M)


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


def glob_to_re(pattern):
    """The authority table's globs, as tools/check_docs.py reads them: * stays in one folder, ** crosses folders."""
    out, i = "", 0
    while i < len(pattern):
        if pattern.startswith("**/", i):
            out, i = out + "(?:.*/)?", i + 3
        elif pattern.startswith("**", i):
            out, i = out + ".*", i + 2
        elif pattern[i] == "*":
            out, i = out + "[^/]*", i + 1
        else:
            out, i = out + re.escape(pattern[i]), i + 1
    return re.compile(out + r"\Z")


def doc_class(rows, path):
    """The class of the first row that matches, as in tools/check_docs.py."""
    return next((c for rx, c in rows if rx.match(path)), None)


def check_historical(base):
    authority = git("show", f"{base}:{AUTHORITY}")
    if authority.returncode != 0:
        return []
    rows = [(glob_to_re(p), c) for p, c in re.findall(
        r"^\| `([^`]+)` \| (canonical|navigation|generated|historical|template) \|$", authority.stdout, re.M)]
    listed = git("ls-tree", "-r", "--name-only", base, "docs/").stdout.split()
    errs = []
    for path in listed:
        if doc_class(rows, path) != "historical":
            continue
        old = git("show", f"{base}:{path}").stdout.rstrip("\n")
        new = git("show", f"HEAD:{path}")
        if new.returncode != 0:
            errs.append(f"{path}: a historical record was deleted or renamed")
        elif not new.stdout.startswith(old):
            errs.append(f"{path}: a historical record changed; it is append-only, so add a new entry at the end")
    return errs


def founder_reset(base):
    """True only for the one change that adds the first founder-approved ADR reset entry."""
    old, new = git("show", f"{base}:{LOG}").stdout, git("show", f"HEAD:{LOG}").stdout
    return not RESET.findall(old) and len(RESET.findall(new)) == 1


def moved_out(base):
    """The ADR numbers named by founder move entries that this change appends to the log."""
    old, new = git("show", f"{base}:{LOG}").stdout, git("show", f"HEAD:{LOG}").stdout
    before = set(MOVE.findall(old))
    return {n[4:] for names in MOVE.findall(new) if names not in before for n in names.split(", ")}


def check(base):
    if founder_reset(base):
        return []
    moved = moved_out(base)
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
            if path[len("docs/adr/"):][:4] not in moved:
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
