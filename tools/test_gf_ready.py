"""Tests for tools/gf_ready.py. Each check is shown failing on a planted case and passing on a clean one.
Run: python -I tools/test_gf_ready.py"""

import pathlib, shutil, subprocess, sys, tempfile, textwrap, unittest

sys.dont_write_bytecode = True
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import gf_ready  # noqa: E402

NOREPLY = "1+bot@users.noreply.github.com"
# built at run time so this file itself holds no real-looking address (check 9 scans it)
PERSONAL = "me" + "@" + "gmail.com"
OTHER = "someone" + "@" + "gmail.com"


def repo(files, email=NOREPLY):
    root = pathlib.Path(tempfile.mkdtemp())
    for rel, text in files.items():
        (root / rel).parent.mkdir(parents=True, exist_ok=True)
        (root / rel).write_bytes(text if isinstance(text, bytes) else text.encode("utf-8"))
    git = ["git", "-c", f"user.email={email}", "-c", "user.name=t", "-c", "commit.gpgsign=false"]
    subprocess.run(["git", "init", "-q"], cwd=root, check=True)
    subprocess.run(["git", "config", "core.hooksPath", "/dev/null"], cwd=root, check=True)
    subprocess.run(["git", "add", "-A"], cwd=root, check=True)
    subprocess.run(git + ["commit", "-q", "-m", "init", "--no-verify"], cwd=root, check=True)
    return root


class ForbiddenReferences(unittest.TestCase):
    def test_each_kind_fails_outside_the_allow_list(self):
        root = repo({
            "docs/a.md": "See src/app/page.tsx and plans/x.md.\nOwned by DA-024.\nLike Zalando does.\nRead docs/context/LOG.md.\n",
            "src/legacy.ts": "x",
        })
        errs = "\n".join(gf_ready.forbidden_references(root))
        for want in ("src/legacy.ts: prototype folder is tracked", "docs/a.md:1: prototype folder path",
                     "docs/a.md:2: old governance id", "docs/a.md:3: real retailer name", "docs/a.md:4: archived docs/context"):
            self.assertIn(want, errs)

    def test_allowed_paths_and_monorepo_paths_pass(self):
        root = repo({
            "docs/adr/0001-x.md": "Under DA-007, modules live in src/modules.\n",
            "docs/api/API_GUIDELINES.md": "Base: Zalando's published guidelines.\n",
            "docs/b.md": "Code lives in apps/server/src/ and packages/x/src/.\n",
        })
        self.assertEqual(gf_ready.forbidden_references(root), [])

    def test_the_retailer_allowance_does_not_cover_other_kinds(self):
        root = repo({"docs/api/API_GUIDELINES.md": "Owned by DA-005.\n"})
        self.assertEqual(gf_ready.forbidden_references(root), ["docs/api/API_GUIDELINES.md:1: old governance id"])


class Content(unittest.TestCase):
    def test_personal_identity_email_and_binary_fail(self):
        root = repo({"docs/a.md": f"Write to {OTHER}\n", "img/photo.jpg": b"\xff\xd8\x00\x00"}, email=PERSONAL)
        errs = "\n".join(e for e in gf_ready.content(root) if not e.startswith("gitleaks"))
        self.assertIn(f"identity {PERSONAL} is not a no-reply address", errs)
        self.assertIn(f"docs/a.md: e-mail address {OTHER}", errs)
        self.assertIn("img/photo.jpg: binary file", errs)

    def test_example_and_noreply_addresses_pass(self):
        root = repo({"docs/a.md": "Use test@example.test or t@example.invalid.\nCo-Authored-By: x <noreply@anthropic.com>\n"})
        self.assertEqual([e for e in gf_ready.content(root) if not e.startswith("gitleaks")], [])

    def test_github_may_commit_a_squash_merge_but_not_author_one(self):
        gh = "noreply" + "@" + "github.com"
        squash = repo({"a.md": "x\n"})
        subprocess.run(["git", "-c", f"user.email={gh}", "-c", "user.name=GitHub", "commit", "-q", "--amend", "--no-edit", f"--author=bot <{NOREPLY}>"], cwd=squash, check=True)
        self.assertNotIn("is not a no-reply address", "\n".join(gf_ready.content(squash)))
        authored = repo({"a.md": "x\n"}, email=gh)
        self.assertIn(f"identity {gh} is not a no-reply address", "\n".join(gf_ready.content(authored)))

    def test_only_the_listed_commits_are_exempt(self):
        root = repo({"a.md": "x\n"}, email=PERSONAL)
        sha = subprocess.run(["git", "rev-parse", "HEAD"], cwd=root, capture_output=True, text=True).stdout.strip()
        self.assertIn("is not a no-reply address", "\n".join(gf_ready.content(root)))
        gf_ready.KEPT_HISTORY.add(sha)
        try:
            self.assertNotIn("is not a no-reply address", "\n".join(gf_ready.content(root)))
        finally:
            gf_ready.KEPT_HISTORY.discard(sha)

    @unittest.skipUnless(shutil.which("gitleaks"), "gitleaks is not installed")
    def test_a_planted_secret_fails_in_the_tree_and_the_history(self):
        key = "ghp_" + "Ab3dE5gH7jK9mN1pQ3sT5vW7yZ9bC1dF3hJ5"
        root = repo({"config.txt": f"token = {key}\n"})
        errs = "\n".join(gf_ready.content(root))
        self.assertIn("gitleaks (tree)", errs)
        self.assertIn("gitleaks (history)", errs)


class Hooks(unittest.TestCase):
    def test_a_hook_without_the_executable_bit_fails(self):
        root = repo({".githooks/pre-commit": "#!/bin/sh\nexit 0\n"})
        subprocess.run(["git", "update-index", "--chmod=-x", ".githooks/pre-commit"], cwd=root, check=True)
        self.assertIn(".githooks/pre-commit: mode 100644; a git hook must be executable", "\n".join(gf_ready.harness_parity(root)))
        subprocess.run(["git", "update-index", "--chmod=+x", ".githooks/pre-commit"], cwd=root, check=True)
        self.assertNotIn(".githooks/pre-commit", "\n".join(gf_ready.harness_parity(root)))

    def test_a_missing_tool_is_reported_not_raised(self):
        self.assertEqual(gf_ready.run(["no-such-tool-xyz"])[0], 127)

    def test_a_failing_git_fails_the_checks_instead_of_passing_on_empty_output(self):
        real = gf_ready.run
        gf_ready.run = lambda cmd, root=gf_ready.ROOT: (127, "git is not installed") if cmd[0] == "git" else real(cmd, root)
        try:
            for check in (gf_ready.forbidden_references, gf_ready.content, gf_ready.harness_parity):
                with self.assertRaises(gf_ready.ToolFailed, msg=check.__name__):
                    check(gf_ready.ROOT)
            self.assertEqual(gf_ready.main(["--references"]), 1)
        finally:
            gf_ready.run = real

    def test_outside_a_repository_the_references_check_fails(self):
        self.assertRaises(gf_ready.ToolFailed, gf_ready.forbidden_references, pathlib.Path(tempfile.mkdtemp()))


class GatesAndJobs(unittest.TestCase):
    def test_a_ci_job_that_serves_no_gate_fails(self):
        ci = textwrap.dedent("""\
            jobs:
              docs-gate: {runs-on: x}
              stray: {runs-on: x}
              gates: {runs-on: x}
            """)
        gates = "gates:\n  - {id: G-001, ci_job: docs-gate}\n"
        root = repo({".github/workflows/ci.yml": ci, "docs/testing/quality-gates.yaml": gates})
        self.assertEqual(gf_ready.ci_jobs_serve_gates(root), [".github/workflows/ci.yml: job stray serves no gate in quality-gates.yaml"])


class LiveRepository(unittest.TestCase):
    def test_live_tree_has_no_forbidden_reference_and_every_job_serves_a_gate(self):
        self.assertEqual(gf_ready.forbidden_references(gf_ready.ROOT), [])
        self.assertEqual(gf_ready.ci_jobs_serve_gates(gf_ready.ROOT), [])


if __name__ == "__main__":
    unittest.main()
