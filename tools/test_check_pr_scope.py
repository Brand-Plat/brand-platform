"""Tests for tools/check_pr_scope.py: each rule has a case that fails and a near miss that passes."""
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import check_pr_scope as scope  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent
REVIEWED = "Built-by: anthropic\nReviewed-by: openai\n"
CODE = "apps/server/src/modules/payments/domain/refund.ts"
TEST = "apps/server/src/modules/payments/domain/refund.test.ts"


class TwoPullRequests(unittest.TestCase):
    def test_code_and_its_tests_in_one_pull_request_fail(self):
        errs = scope.check([CODE, TEST], REVIEWED)
        self.assertEqual(len(errs), 1)
        self.assertIn("payments: this pull request changes both the code", errs[0])

    def test_code_and_its_spec_in_one_pull_request_fail(self):
        self.assertTrue(scope.check([CODE, "docs/modules/payments/TESTS.md"], REVIEWED))

    def test_tests_alone_and_code_alone_pass(self):
        self.assertEqual(scope.check([TEST, "docs/modules/payments/SPEC.md"], REVIEWED), [])
        self.assertEqual(scope.check([CODE, "docs/modules/payments/README.md"], REVIEWED), [])

    def test_other_modules_are_not_restricted(self):
        self.assertEqual(scope.check(["apps/server/src/modules/catalogue/x.ts", "apps/server/src/modules/catalogue/x.test.ts"], ""), [])

    def test_shared_money_package_counts(self):
        self.assertTrue(scope.check(["packages/domain-et/src/vat.ts", "packages/domain-et/src/vat.test.ts"], REVIEWED))


class CrossProviderReview(unittest.TestCase):
    def test_missing_declarations_fail(self):
        errs = scope.check([CODE], "")
        self.assertEqual([e.split(":")[0] for e in errs], ["money, authentication or security code changed (payments)"] * 2)

    def test_the_empty_template_lines_count_as_missing(self):
        template = (ROOT / ".github/pull_request_template.md").read_text(encoding="utf-8")
        self.assertEqual(len(scope.check([CODE], template)), 2)

    def test_same_provider_fails(self):
        errs = scope.check([CODE], "Built-by: openai\nReviewed-by: OpenAI\n")
        self.assertEqual(len(errs), 1)
        self.assertTrue(errs[0].startswith("Built-by and Reviewed-by are both openai: "), errs)

    def test_same_provider_with_a_fresh_reviewer_passes(self):
        self.assertEqual(scope.check([CODE], "Built-by: anthropic\nReviewed-by: anthropic\nReview-context: none\n"), [])
        self.assertEqual(scope.check([CODE], "Built-by: anthropic\nReviewed-by: anthropic\nreview-context: None\n"), [])

    def test_web_editor_line_endings_pass(self):
        self.assertEqual(scope.check([CODE], "Built-by: anthropic\r\nReviewed-by: openai\r\n"), [])
        self.assertEqual(scope.check([CODE], "Built-by: anthropic\r\nReviewed-by: anthropic\r\nReview-context: none\r\n"), [])

    def test_a_second_review_context_that_is_not_none_cancels_it(self):
        for body in ("Review-context: none\nReview-context: shared\n", "Review-context: shared\nReview-context: none\n"):
            self.assertEqual(len(scope.check([CODE], f"Built-by: anthropic\nReviewed-by: anthropic\n{body}")), 1, body)

    def test_any_other_review_context_does_not_count(self):
        for context in ("Review-context: shared\n", "Review-context:\n", "Review-context: none, mostly\n", ""):
            errs = scope.check([CODE], f"Built-by: anthropic\nReviewed-by: anthropic\n{context}")
            self.assertEqual(len(errs), 1, context)

    def test_unknown_provider_fails(self):
        self.assertIn("Reviewed-by: 'me' is not one of", scope.check([CODE], "Built-by: google\nReviewed-by: me\n")[0])

    def test_different_providers_and_a_human_pass(self):
        self.assertEqual(scope.check([CODE], REVIEWED), [])
        self.assertEqual(scope.check([CODE], "Built-by: human\nReviewed-by: human\n"), [])


class CodeOwners(unittest.TestCase):
    def test_every_sensitive_path_needs_the_founder(self):
        owners = (ROOT / ".github/CODEOWNERS").read_text(encoding="utf-8")
        for m in scope.SENSITIVE:
            self.assertIn(f"/apps/server/src/modules/{m}/", owners)
            if (ROOT / "docs/modules" / m).is_dir():
                self.assertIn(f"/docs/modules/{m}/", owners)
        for prefix in scope.SHARED:
            self.assertIn(f"/{prefix}", owners)


class PathsFile(unittest.TestCase):
    def test_paths_from_a_file_are_checked_like_paths_given_inline(self):
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            listed = pathlib.Path(d, "paths.txt")
            listed.write_text(f"{CODE}\n{TEST}\n", encoding="utf-8")
            body = pathlib.Path(d, "body.md")
            body.write_text(REVIEWED, encoding="utf-8")
            self.assertEqual(scope.main(["--paths-file", str(listed), "--pr-body", str(body)]), 1)
            listed.write_text(f"{CODE}\n", encoding="utf-8")
            self.assertEqual(scope.main(["--paths-file", str(listed), "--pr-body", str(body)]), 0)


if __name__ == "__main__":
    unittest.main()
