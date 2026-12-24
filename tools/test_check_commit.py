"""Tests for tools/check_commit.py. Run: python3 -I tools/test_check_commit.py"""
import importlib.util
import tempfile
import unittest
from pathlib import Path

SPEC = importlib.util.spec_from_file_location("check_commit", Path(__file__).resolve().parent / "check_commit.py")
cc = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(cc)

TASKS = {"T0-041": "Inventory", "T0-019": "Supply chain", "T0-012": "Docs CI"}
SPEC_MD = "| INV-001 | Stock never negative |\n| INV-002 | Reservation expiry |\n"
GOOD = "feat(inventory): reserve stock with a ttl\n\nWhy this exists.\n\nTask: T0-041\nReq: INV-001, INV-002\n"
MODULE_FILE = "apps/server/src/modules/inventory/domain/reserve.ts"


class CheckCommit(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        (self.root / "docs/product/tasks").mkdir(parents=True)
        for tid, title in TASKS.items():
            (self.root / f"docs/product/tasks/{tid}.yaml").write_text(f"id: {tid}\ntitle: {title}\n", encoding="utf-8")
        (self.root / "docs/modules/inventory").mkdir(parents=True)
        (self.root / "docs/modules/inventory/SPEC.md").write_text(SPEC_MD, encoding="utf-8")
        (self.root / "factory/decisions").mkdir(parents=True)
        (self.root / "factory/decisions/FD-003.md").write_text("# FD-003: The inner loop\n\nSee FD-009.\n", encoding="utf-8")

    def tearDown(self):
        self.tmp.cleanup()

    def msg(self, text, paths=()):
        return cc.check_message(text, list(paths), self.root)

    def test_good_message_passes(self):
        self.assertEqual(self.msg(GOOD, [MODULE_FILE]), [])

    def test_agent_attribution_trailers_are_ignored(self):
        text = GOOD + "Co-Authored-By: Claude <noreply@anthropic.com>\nClaude-Session: https://claude.ai/code/session_x\n"
        self.assertEqual(self.msg(text, [MODULE_FILE]), [])

    def test_subject_rules(self):
        for subject in ("Update stuff", "feat: no scope", "feat(Inventory): upper scope", "feat(inventory): Capital start",
                        "feat(inventory): ends with period.", "feat(inventory): " + "x" * 80, "wip(inventory): bad type"):
            with self.subTest(subject=subject):
                self.assertTrue(self.msg(subject + "\n\nTask: T0-041\n"), subject)

    def test_missing_task_trailer(self):
        errors = self.msg("fix(db): correct index name\n\nbody text\n")
        self.assertTrue(any("missing `Task:" in e for e in errors))

    def test_unknown_task(self):
        errors = self.msg("fix(db): correct index name\n\nTask: T0-999\n")
        self.assertTrue(any("T0-999" in e and "not a task" in e for e in errors))

    def test_malformed_task(self):
        errors = self.msg("fix(db): correct index name\n\nTask: 41\n")
        self.assertTrue(any("not a task id" in e for e in errors))

    def test_factory_work_names_a_factory_decision(self):
        text = "feat(factory): check before handing off\n\nWhy.\n\nTask: FD-003\n"
        self.assertEqual(self.msg(text, ["tools/factory/run.mjs", "factory/factory.yaml", "AGENTS.md"]), [])
        self.assertEqual(cc.check_branch("feat/fd-003-inner-loop", self.root), [])
        self.assertEqual(cc.check_pr("feat(factory): check before handing off", "Why.\n\nTask: FD-003\n",
                                     "feat/fd-003-inner-loop", ["tools/factory/run.mjs"], self.root), [])

    def test_a_factory_decision_must_exist_as_a_file(self):
        errors = self.msg("feat(factory): x\n\nTask: FD-009\n")
        self.assertTrue(any("FD-009" in e and "decision file factory/decisions/FD-009.md" in e for e in errors), errors)
        self.assertTrue(cc.check_branch("feat/fd-009-x", self.root))

    def test_a_factory_decision_never_covers_platform_code(self):
        for path in ("apps/web/src/page.tsx", "packages/domain-et/src/vat.ts"):
            with self.subTest(path=path):
                errors = self.msg("feat(factory): x\n\nTask: FD-003\n", [path])
                self.assertTrue(any("platform code" in e and path in e for e in errors), errors)

    def test_subject_only_has_no_trailers(self):
        errors = self.msg("fix(db): correct index name\n")
        self.assertTrue(any("missing `Task:" in e for e in errors))

    def test_req_required_for_module_code(self):
        text = "feat(inventory): reserve stock\n\nTask: T0-041\n"
        self.assertTrue(any("missing `Req:" in e for e in self.msg(text, [MODULE_FILE])))
        self.assertEqual(self.msg(text, ["docs/README.md"]), [])

    def test_a_fix_to_code_needs_a_test(self):
        text = "fix(tools): stop the doc check crashing on an empty file\n\nTask: T0-012\n"
        errors = self.msg(text, ["tools/check_docs.py"])
        self.assertTrue(any("R-TEST-024" in e and "tools/check_docs.py" in e for e in errors), errors)
        self.assertEqual(self.msg(text, ["tools/check_docs.py", "tools/test_check_docs.py"]), [])
        self.assertEqual(self.msg(text, ["tools/check_docs.py", "tests/hygiene/hygiene.test.mjs"]), [])

    def test_a_fix_without_code_or_another_type_needs_no_test(self):
        self.assertEqual(self.msg("fix(docs): correct a broken link\n\nTask: T0-012\n", ["docs/README.md"]), [])
        self.assertEqual(self.msg("feat(tools): add a check\n\nTask: T0-012\n", ["tools/check_docs.py"]), [])
        self.assertEqual(self.msg("fix(tools): change only a test\n\nTask: T0-012\n", ["tests/x/y.test.mjs"]), [])

    def test_a_fix_pull_request_needs_a_test(self):
        errors = cc.check_pr("fix(tools): handle an empty file", "Why.\n\nTask: T0-012\n", "fix/t0-012-empty-file", ["tools/check_docs.py"], self.root)
        self.assertTrue(any("R-TEST-024" in e for e in errors), errors)

    def test_unknown_requirement(self):
        text = "feat(inventory): reserve stock\n\nTask: T0-041\nReq: INV-777\n"
        self.assertTrue(any("INV-777" in e for e in self.msg(text, [MODULE_FILE])))

    def test_malformed_requirement(self):
        text = "feat(inventory): reserve stock\n\nTask: T0-041\nReq: inv1\n"
        self.assertTrue(any("not a requirement id" in e for e in self.msg(text, [MODULE_FILE])))

    def test_comment_lines_are_ignored(self):
        text = "# Please enter the commit message\n" + GOOD
        self.assertEqual(self.msg(text, [MODULE_FILE]), [])

    def test_empty_message(self):
        self.assertEqual(self.msg("# only a comment\n"), ["empty commit message"])

    def pr(self, title="docs(repo): add engineering workflow", body="Task: T0-012\n", branch="docs/t0-012-workflow", paths=()):
        return cc.check_pr(title, body, branch, list(paths), self.root)

    def test_good_pr_passes(self):
        self.assertEqual(self.pr(), [])

    def test_pr_trailers_may_precede_attribution_lines(self):
        body = "What and why.\n\nTask: T0-012\n\nGenerated with a tool.\nhttps://example.test/x\n"
        self.assertEqual(self.pr(body=body), [])

    def test_pr_template_placeholder_task_fails(self):
        errors = self.pr(body="Task: T0-000\nReq: \n", branch="docs/t0-000-workflow")
        self.assertTrue(any("T0-000" in e for e in errors))

    def test_pr_without_task(self):
        self.assertTrue(any("missing `Task:" in e for e in self.pr(body="No trailers here.\n")))

    def test_pr_branch_must_match_task(self):
        errors = self.pr(branch="docs/t0-041-workflow")
        self.assertTrue(any("branch names T0-041" in e for e in errors))

    def test_a_pull_request_merges_into_main(self):
        self.assertEqual(cc.check_pr("docs(repo): add engineering workflow", "Task: T0-012\n", "docs/t0-012-workflow", [], self.root, "main"), [])
        errors = cc.check_pr("docs(repo): add engineering workflow", "Task: T0-012\n", "docs/t0-012-workflow", [], self.root, "feat/t0-041-stock")
        self.assertTrue(any("base is feat/t0-041-stock" in e and "merge origin/main" in e and "never rebase" in e for e in errors), errors)

    def test_each_commit_on_a_pull_request_names_its_branch_task(self):
        self.assertEqual(cc.check_message(GOOD, [MODULE_FILE], self.root, "feat/t0-041-reserve"), [])
        errors = cc.check_message(GOOD, [MODULE_FILE], self.root, "feat/t0-012-docs")
        self.assertTrue(any("names Task T0-041" in e and "branch is for T0-012" in e for e in errors), errors)
        self.assertEqual(cc.check_message(GOOD, [MODULE_FILE], self.root), [], "a commit hook has no branch to compare")

    def test_pr_branch_format(self):
        self.assertTrue(any("branch" in e for e in self.pr(branch="my-feature")))
        self.assertTrue(any("branch" in e for e in self.pr(branch="feat/t0-041")))

    def test_deps_branch_is_exempt_from_id_in_name(self):
        self.assertEqual(self.pr(title="build(deps): update vitest", body="Task: T0-019\n", branch="deps/vitest-5"), [])

    def test_branch_alone_passes_a_good_name(self):
        self.assertEqual(cc.check_branch("feat/t0-041-reserve", self.root), [])
        self.assertEqual(cc.check_branch("deps/vitest-5", self.root), [])

    def test_branch_alone_names_the_rule_and_how_to_rename(self):
        errors = cc.check_branch("my-feature", self.root)
        self.assertEqual(len(errors), 1)
        self.assertIn("type/t0-041-slug", errors[0])
        self.assertIn("git branch -m", errors[0])
        self.assertTrue(cc.check_branch("feat/t0-041", self.root))
        self.assertTrue(cc.check_branch("feature/t0-041-reserve", self.root))

    def test_branch_alone_needs_a_task_that_exists(self):
        errors = cc.check_branch("feat/t0-777-reserve", self.root)
        self.assertEqual(errors, ["branch names T0-777, which is not a task in the task files"])

    def test_pr_branch_task_must_exist(self):
        errors = self.pr(body="Task: T0-777\n", branch="docs/t0-777-workflow")
        self.assertTrue(any("branch names T0-777, which is not a task" in e for e in errors))

    def test_cli_branch_alone(self):
        self.assertEqual(cc.main(["--root", str(self.root), "--branch", "fix/t0-012-links"]), 0)
        self.assertEqual(cc.main(["--root", str(self.root), "--branch", "fix-links"]), 1)

    def test_pr_title_rules_apply(self):
        self.assertTrue(self.pr(title="Update workflow"))

    def test_cli_exit_codes(self):
        good = self.root / "good.txt"
        bad = self.root / "bad.txt"
        good.write_text(GOOD, encoding="utf-8")
        bad.write_text("oops\n", encoding="utf-8")
        self.assertEqual(cc.main(["--root", str(self.root), "--message", str(good)]), 0)
        paths = self.root / "paths.txt"
        paths.write_text(MODULE_FILE + "\n", encoding="utf-8")
        body = self.root / "body.md"
        body.write_text("Task: T0-041\nReq: INV-001\n", encoding="utf-8")
        self.assertEqual(cc.main(["--root", str(self.root), "--pr-title", "feat(inventory): reserve stock", "--pr-body", str(body),
                                  "--branch", "feat/t0-041-reserve", "--paths", str(paths)]), 0)
        self.assertEqual(cc.main(["--root", str(self.root), "--message", str(bad)]), 1)


if __name__ == "__main__":
    unittest.main()
