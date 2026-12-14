#!/usr/bin/env python3
"""Greenfield readiness gate (GF-READY): may this tree become the public repository?

    python -I tools/gf_ready.py                 local checks, run before the first push
    python -I tools/gf_ready.py --remote O/R    also the GitHub settings of the created repository (needs gh)
    python -I tools/gf_ready.py --references    only check 1, on every pull request (G-066)

Local checks (each prints PASS or FAIL with the reason):
  1  no prototype folders are tracked, and no tracked file references the prototype, the old governance
     ids, the archived docs/context or the real retailer's name, except where ALLOWED says why
  2  every carried checker and test suite exits 0 (the SQL suite runs in CI against a disposable database)
  3  the next-task picker names exactly one task and the generated backlog files are current
  4  every existing quality gate names a CI job, and every CI job serves a gate
  6  the agent guard tests pass; the three harness configs call the one guard; every git hook is executable
  7  every routed reading bundle fits the context budget
  9  public-repository content: no secrets in the tree or the history, only no-reply commit identities,
     no unexpected e-mail addresses, no binary files other than ALLOWED_BINARY
Remote checks (5 and 11, only with --remote): the main ruleset, secret scanning with push protection,
fork pull-request approval and a read-only default workflow token.
Item 8 (two fresh agents agree) is a human step and is not checked here.
"""

import json, pathlib, re, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
PY, NODE = [sys.executable, "-I"], ["node"]

FORBIDDEN = {
    "prototype folder path": re.compile(r"(?<![\w/.-])(?:src|plans|public|reference)/"),
    "old governance id": re.compile(r"\bDA-0\d\d\b|\bRM-\d{2,}\b|remediation/wave-2"),
    "archived docs/context": re.compile(r"docs/context"),
    "real retailer name": re.compile(r"zalando", re.I),
}
# path prefix -> the kinds it may contain, and why
ALLOWED = {
    "docs/adr/": ({"prototype folder path", "old governance id", "real retailer name"},
                  "accepted ADRs are immutable history (G-063)"),
    "docs/api/API_GUIDELINES.md": ({"real retailer name"}, "cites the retailer's published API guidelines, which we adopt"),
    "tools/gf_ready.py": (set(FORBIDDEN), "defines the patterns"),
    "tools/test_gf_ready.py": (set(FORBIDDEN), "fixtures for the patterns"),
    "tools/check_docs.py": ({"archived docs/context", "old governance id"}, "the retired-path guard and its provenance notes"),
    "tools/test_check_docs.py": ({"archived docs/context"}, "fixture for the retired-path guard"),
    "tools/check_naming.py": ({"archived docs/context", "prototype folder path"}, "excluded legacy paths"),
    "tools/icm_walk_test.py": ({"archived docs/context"}, "refuses bundles that load docs/context"),
    "tools/tasks/test_tasks.py": ({"old governance id"}, "fixture for an invalid task id"),
    "tests/agent-guard/guard.test.mjs": ({"old governance id"}, "a branch name in a push fixture"),
    "tests/naming/lint-names.test.mjs": ({"prototype folder path"}, "proves files outside the monorepo roots are ignored"),
    "tests/test-quality/check-test-quality.test.mjs": ({"prototype folder path"}, "proves a root src/ is not scanned"),
    "docs/product/tasks.yaml": ({"prototype folder path"}, "retired prototype tasks keep their history"),
    "docs/product/TASKS.md": ({"prototype folder path"}, "generated from tasks.yaml"),
}
ALLOWED_BINARY = {".agents/skills/modern-web-guidance/LICENSE"}
GITHUB_COMMITTER = "noreply" + "@" + "github.com"  # built at runtime so this file does not contain an address
# Squash merges of 2026-12-14 authored with the agent account's own e-mail before it was made private.
# The founder chose to keep history rather than force-push main; the address is already public.
KEPT_HISTORY = {
    "013d95aba0f97e89e93ca7a7673ad33a72916e6a",
    "745e079846278db268bc50147d6490c9c04f1a63",
    "3ac3e6519aed0278870b225e7be14a5dcdd9d613",
}
NOREPLY = re.compile(r"^\d+\+[A-Za-z0-9-]+@users\.noreply\.github\.com$|^noreply@anthropic\.com$")
EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}")
EMAIL_OK = re.compile(r"(?:@users\.noreply\.github\.com|@anthropic\.com|@example\.(?:com|org|net|test|invalid)|\.invalid|\.test)$")
CARRIED = [
    PY + ["tools/check_docs.py"], PY + ["tools/check_events.py"], PY + ["tools/check_roles.py"],
    PY + ["tools/check_gates.py"], PY + ["tools/check_rules.py"], PY + ["tools/check_naming.py"],
    PY + ["tools/check_contracts.py"], PY + ["tools/tasks/check.py", "--stage", "0", "--ready"],
    PY + ["tools/test_check_docs.py"], PY + ["tools/test_check_gates.py"], PY + ["tools/test_check_rules.py"],
    PY + ["tools/test_naming.py"], PY + ["tools/test_check_commit.py"], PY + ["tools/test_icm_walk_test.py"],
    PY + ["tools/test_check_adr_immutable.py"], PY + ["tools/test_check_pr_scope.py"], PY + ["tools/tasks/test_tasks.py"],
    PY + ["tools/test_gf_ready.py"],
    NODE + ["tools/check-hygiene.mjs"], NODE + ["tools/sync-agent-skills.mjs", "--check"], NODE + ["tools/lint-names.mjs"],
    NODE + ["tools/check-tsconfig.mjs"],
]
HARNESS = (".claude/settings.json", ".codex/hooks.json", ".agents/hooks.json")


def run(cmd, root=ROOT):
    try:
        r = subprocess.run(cmd, cwd=root, capture_output=True, text=True, encoding="utf-8", errors="replace")
    except FileNotFoundError:
        return 127, f"{cmd[0]} is not installed"  # a missing tool fails the check; it never passes silently
    return r.returncode, (r.stdout + r.stderr).strip()


class ToolFailed(Exception):
    """A command whose output a check depends on failed; the check must fail, never pass on empty output."""


def git(root, *args):
    code, out = run(["git", *args], root)
    if code:
        raise ToolFailed(f"git {' '.join(args)} exit {code}: {out.splitlines()[-1] if out else 'no output'}")
    return out


def tracked(root):
    return [f for f in git(root, "ls-files", "-z").split("\0") if f]


def allowed(path, kind):
    return any(path.startswith(p) and kind in kinds for p, (kinds, _) in ALLOWED.items())


def forbidden_references(root):
    errs = []
    for f in tracked(root):
        if re.match(r"(?:src|public|plans|reference)/", f):
            errs.append(f"{f}: prototype folder is tracked")
            continue
        p = root / f
        if not p.is_file() or b"\0" in p.read_bytes()[:4096]:
            continue
        for n, line in enumerate(p.read_text(encoding="utf-8", errors="replace").splitlines(), 1):
            for kind, rx in FORBIDDEN.items():
                if rx.search(line) and not allowed(f, kind):
                    errs.append(f"{f}:{n}: {kind}")
    return errs


def ci_jobs_serve_gates(root):
    import yaml
    jobs = set((yaml.safe_load((root / ".github/workflows/ci.yml").read_text(encoding="utf-8")) or {}).get("jobs", {}))
    gates = yaml.safe_load((root / "docs/testing/quality-gates.yaml").read_text(encoding="utf-8"))
    used = {g.get("ci_job") for g in gates["gates"] if g.get("ci_job")}
    return [f".github/workflows/ci.yml: job {j} serves no gate in quality-gates.yaml" for j in sorted(jobs - used - {"gates"})]


def content(root):
    errs = []
    for rev, label in ((None, "tree"), ("history", "history")):
        cmd = ["gitleaks", "dir", ".", "--no-banner", "--redact"] if rev is None else ["gitleaks", "git", ".", "--no-banner", "--redact"]
        code, out = run(cmd, root)
        if code != 0:
            errs.append(f"gitleaks ({label}) exit {code}: {out.splitlines()[-1] if out else 'no output'}")
    for line in git(root, "log", "--format=%H %ae %ce").splitlines():
        sha, author, committer = line.split()
        if sha in KEPT_HISTORY:
            continue
        # GitHub commits squash merges made in its web interface or API with its own no-reply address.
        for e in [author] + ([] if committer == GITHUB_COMMITTER else [committer]):
            if not NOREPLY.match(e):
                errs.append(f"commit {sha[:7]}: identity {e} is not a no-reply address")
    for f in tracked(root):
        p = root / f
        if not p.is_file():
            continue
        data = p.read_bytes()
        if b"\0" in data[:4096]:
            if f not in ALLOWED_BINARY:
                errs.append(f"{f}: binary file; third-party images and documents need a licence check first")
            continue
        for e in EMAIL.findall(data.decode("utf-8", "replace")):
            if not EMAIL_OK.search(e) and not NOREPLY.match(e):
                errs.append(f"{f}: e-mail address {e}")
    return errs


def harness_parity(root):
    errs = []
    # git ignores a hook without the executable bit, so on Linux and macOS every hook would be skipped silently
    for line in git(root, "ls-files", "-s", "--", ".githooks").splitlines():
        mode, _, _, path = line.split(maxsplit=3)
        if mode != "100755":
            errs.append(f"{path}: mode {mode}; a git hook must be executable (git update-index --chmod=+x)")
    for h in HARNESS:
        p = root / h
        if not p.is_file() or "tools/agent-guard/hook.mjs" not in p.read_text(encoding="utf-8"):
            errs.append(f"{h}: does not call tools/agent-guard/hook.mjs")
    code, out = run(NODE + ["--test", "tests/agent-guard/guard.test.mjs"], root)
    if code:
        errs.append("tests/agent-guard/guard.test.mjs failed:\n" + out[-1500:])
    return errs


def local_checks(root=ROOT):
    checks = {}
    checks["1 forbidden references"] = forbidden_references(root)
    failed = []
    for cmd in CARRIED:
        code, out = run(cmd, root)
        if code:
            failed.append(f"{' '.join(cmd[len(PY) if cmd[0] == sys.executable else 1:])} exit {code}: {out.splitlines()[-1] if out else ''}")
    checks["2 carried checkers"] = failed
    code, out = run(PY + ["tools/tasks/next.py"], root)
    ids = re.findall(r"^(T[0-9A-E]-\d{3}|S-\d{3}|X-\d{3})\b", out, re.M)
    errs = [] if code == 0 and len(ids) == 1 else [f"next.py printed {len(ids)} task ids (exit {code})"]
    code, out = run(PY + ["tools/tasks/render.py", "--check"], root)
    checks["3 next task and generated files"] = errs + ([f"render.py --check: {out}"] if code else [])
    checks["4 gates and CI jobs"] = ci_jobs_serve_gates(root)
    checks["6/10 agent guard and harness parity"] = harness_parity(root)
    code, out = run(PY + ["tools/icm_walk_test.py", "--strict-budget"], root)
    checks["7 context budget"] = [] if code == 0 else [l for l in out.splitlines() if "exceeds" in l or "Missing" in l]
    checks["9 public-repository content"] = content(root)
    return checks


def remote_checks(repo):
    def api(path):
        code, out = run(["gh", "api", path])
        return json.loads(out) if code == 0 else {"_error": out}

    errs = []
    rules = api(f"repos/{repo}/rules/branches/main")
    kinds = {r.get("type") for r in rules} if isinstance(rules, list) else set()
    for need in ("deletion", "non_fast_forward", "pull_request", "required_status_checks"):
        if need not in kinds:
            errs.append(f"main: ruleset rule {need} is not active")
    pr = next((r.get("parameters", {}) for r in rules if r.get("type") == "pull_request"), {}) if isinstance(rules, list) else {}
    if not pr.get("require_code_owner_review"):
        errs.append("main: code-owner review is not required")
    if (pr.get("required_approving_review_count") or 0) < 1:
        errs.append("main: no approval is required, so the agent account could merge its own pull requests")
    info = api(f"repos/{repo}")
    sa = info.get("security_and_analysis") or {}
    for k in ("secret_scanning", "secret_scanning_push_protection"):
        if (sa.get(k) or {}).get("status") != "enabled":
            errs.append(f"{k} is not enabled")
    perms = api(f"repos/{repo}/actions/permissions/workflow")
    if perms.get("default_workflow_permissions") != "read":
        errs.append("the default workflow token is not read-only")
    fork = api(f"repos/{repo}/actions/permissions/fork-pr-contributor-approval")
    if fork.get("approval_policy") not in ("all_external_contributors", "first_time_contributors"):
        errs.append(f"fork pull-request approval is {fork.get('approval_policy') or fork.get('_error', 'unknown')}")
    return {"5/11 repository settings": errs}


def main(argv):
    try:
        return checks_and_report(argv)
    except ToolFailed as e:
        print(f"FAIL  {e}")
        return 1


def checks_and_report(argv):
    if "--references" in argv:
        errs = forbidden_references(ROOT)
        print("\n".join(errs) if errs else "references OK: no prototype path, old governance id, docs/context or retailer name")
        return 1 if errs else 0
    checks = local_checks()
    if "--remote" in argv:
        checks.update(remote_checks(argv[argv.index("--remote") + 1]))
    for name, errs in checks.items():
        print(f"{'PASS' if not errs else 'FAIL'}  {name}")
        for e in errs[:40]:
            print(f"      {e}")
        if len(errs) > 40:
            print(f"      ... and {len(errs) - 40} more")
    if "--remote" not in argv:
        print("PENDING  5/11 repository settings (run with --remote OWNER/REPO once the repository exists)")
    print("HUMAN  8 two fresh agents agree on the north star, the stage and the next task")
    return 1 if any(checks.values()) else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
