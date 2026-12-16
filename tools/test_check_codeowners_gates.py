#!/usr/bin/env python3
"""Tests for tools/check_codeowners_gates.py: each rule has a case that fails and a near miss that passes."""
import pathlib
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import check_codeowners_gates as owners  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent
GATES = """gates:
  - id: G-031
    tool: tests/money/money.test.mjs
    command: node --test tests/money/money.test.mjs
    proof: runs against docs/architecture/MONEY.md
"""
CI = """jobs:
  tools:
    steps:
      - name: SQL
        run: bash tests/sql/run.sh
"""
FILES = ["tests/money/money.test.mjs", "tests/sql/run.sh", "docs/architecture/MONEY.md", "docs/modules/search/AGENTS.md", "CLAUDE.md", "factory/factory.yaml", ".gitleaks.toml", "apps/web/page.ts", "eslint.config.mjs", "packages/config-ts/base.json", "tools/new-check.mjs", "README.md", "docs/process/ENGINEERING_WORKFLOW.md"]


def repo(codeowners: str) -> list[str]:
    with tempfile.TemporaryDirectory() as d:
        root = pathlib.Path(d)
        for rel, text in {"docs/testing/quality-gates.yaml": GATES, ".github/workflows/ci.yml": CI, ".github/CODEOWNERS": codeowners}.items():
            (root / rel).parent.mkdir(parents=True, exist_ok=True)
            (root / rel).write_text(text, encoding="utf-8")
        return owners.check(root, FILES + ["docs/testing/quality-gates.yaml", ".github/workflows/ci.yml", ".github/CODEOWNERS"])


ALL = "/tests/ @o\n/.github/ @o\n/docs/testing/ @o\n**/AGENTS.md @o\n/CLAUDE.md @o\n/factory/ @o\n/.gitleaks.toml @o\n/eslint.config.mjs @o\n/packages/config-ts/ @o\n/tools/ @o\n/docs/process/ @o\n"


class Patterns(unittest.TestCase):
    def test_anchored_directory_owns_everything_under_it(self):
        self.assertTrue(owners.pattern_regex("/tests/").match("tests/money/money.test.mjs"))
        self.assertFalse(owners.pattern_regex("/tests/").match("apps/tests/x.ts"))

    def test_a_bare_name_matches_anywhere_and_a_double_star_any_depth(self):
        self.assertTrue(owners.pattern_regex("AGENTS.md").match("docs/modules/search/AGENTS.md"))
        self.assertTrue(owners.pattern_regex("**/AGENTS.md").match("AGENTS.md"))
        self.assertTrue(owners.pattern_regex("**/AGENTS.md").match("docs/modules/search/AGENTS.md"))
        self.assertFalse(owners.pattern_regex("**/AGENTS.md").match("docs/modules/search/AGENTS.mdx"))

    def test_a_single_star_stays_in_one_directory(self):
        self.assertTrue(owners.pattern_regex("/docs/*.md").match("docs/STAGES.md"))
        self.assertFalse(owners.pattern_regex("/docs/*.md").match("docs/modules/x.md"))

    def test_comments_and_lines_without_an_owner_are_ignored(self):
        self.assertEqual(owners.owned_patterns("# /tests/ @o\n/apps/\n"), [])


class Required(unittest.TestCase):
    def test_everything_owned_passes(self):
        self.assertEqual(repo(ALL), [])

    def test_a_gate_command_outside_the_owners_fails(self):
        errors = repo(ALL.replace("/tests/ @o\n", "/tests/sql/ @o\n"))
        self.assertEqual(errors, ["tests/money/money.test.mjs: defines a check (G-031 tool) but no .github/CODEOWNERS pattern owns it"])

    def test_a_ci_step_script_outside_the_owners_fails(self):
        self.assertIn("tests/sql/run.sh: defines a check (ci.yml step 'SQL') but no .github/CODEOWNERS pattern owns it", repo(ALL.replace("/tests/ @o\n", "/tests/money/ @o\n")))

    def test_agent_instructions_and_the_factory_must_be_owned(self):
        errors = repo(ALL.replace("**/AGENTS.md @o\n", "").replace("/factory/ @o\n", "").replace("/CLAUDE.md @o\n", ""))
        self.assertEqual(sorted(e.split(":")[0] for e in errors), ["CLAUDE.md", "docs/modules/search/AGENTS.md", "factory/factory.yaml"])

    def test_check_configuration_must_be_owned(self):
        self.assertEqual([e.split(":")[0] for e in repo(ALL.replace("/.gitleaks.toml @o\n", ""))], [".gitleaks.toml"])

    def test_configs_no_gate_names_must_be_owned(self):
        errors = repo(ALL.replace("/eslint.config.mjs @o\n", "").replace("/packages/config-ts/ @o\n", "").replace("/tools/ @o\n", ""))
        self.assertEqual(sorted(e.split(":")[0] for e in errors), ["eslint.config.mjs", "packages/config-ts/base.json", "tools/new-check.mjs"])

    def test_the_gate_catalogue_must_be_owned(self):
        self.assertEqual([e.split(":")[0] for e in repo(ALL.replace("/docs/testing/ @o\n", ""))], ["docs/testing/quality-gates.yaml"])

    def test_the_process_docs_must_be_owned(self):
        self.assertEqual([e.split(":")[0] for e in repo(ALL.replace("/docs/process/ @o\n", ""))], ["docs/process/ENGINEERING_WORKFLOW.md"])

    def test_the_readme_is_not_required(self):
        self.assertNotIn("README.md", " ".join(repo(ALL)))

    def test_what_a_check_runs_against_and_product_code_are_not_required(self):
        errors = repo(ALL)
        self.assertNotIn("docs/architecture/MONEY.md", " ".join(errors))
        self.assertNotIn("apps/web/page.ts", " ".join(errors))

    def test_skills_are_not_required(self):
        extra = [".claude/skills/x/SKILL.md", ".agents/skills/x/SKILL.md", "skills-lock.json"]
        with tempfile.TemporaryDirectory() as d:
            root = pathlib.Path(d)
            for rel, text in {"docs/testing/quality-gates.yaml": GATES, ".github/workflows/ci.yml": CI, ".github/CODEOWNERS": ALL}.items():
                (root / rel).parent.mkdir(parents=True, exist_ok=True)
                (root / rel).write_text(text, encoding="utf-8")
            errors = owners.check(root, FILES + extra + ["docs/testing/quality-gates.yaml", ".github/workflows/ci.yml", ".github/CODEOWNERS"])
        self.assertEqual(errors, [])

    def test_the_agent_hook_configuration_must_be_owned(self):
        files = FILES + [".claude/settings.json", ".agents/hooks.json", "docs/testing/quality-gates.yaml", ".github/workflows/ci.yml", ".github/CODEOWNERS"]
        with tempfile.TemporaryDirectory() as d:
            root = pathlib.Path(d)
            for rel, text in {"docs/testing/quality-gates.yaml": GATES, ".github/workflows/ci.yml": CI, ".github/CODEOWNERS": ALL}.items():
                (root / rel).parent.mkdir(parents=True, exist_ok=True)
                (root / rel).write_text(text, encoding="utf-8")
            errors = owners.check(root, files)
        self.assertEqual(sorted(e.split(":")[0] for e in errors), [".agents/hooks.json", ".claude/settings.json"])

    def test_a_missing_codeowners_file_fails(self):
        with tempfile.TemporaryDirectory() as d:
            self.assertEqual(owners.check(pathlib.Path(d), []), [".github/CODEOWNERS: missing"])

    def test_the_repository_passes(self):
        self.assertEqual(owners.check(ROOT), [])


if __name__ == "__main__":
    unittest.main()
