"""Tests for tools/check_codeowners_gates.py: each rule has a case that fails and a near miss that passes."""
import pathlib
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import check_codeowners_gates as owners  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent
GATE = "docs/testing/gates/G-031.yaml"
GATES = """id: G-031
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
        for rel, text in {GATE: GATES, ".github/workflows/ci.yml": CI, ".github/CODEOWNERS": codeowners}.items():
            (root / rel).parent.mkdir(parents=True, exist_ok=True)
            (root / rel).write_text(text, encoding="utf-8")
        return owners.check(root, FILES + [GATE, ".github/workflows/ci.yml", ".github/CODEOWNERS"])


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
        self.assertEqual([e.split(":")[0] for e in repo(ALL.replace("/docs/testing/ @o\n", ""))], [GATE])

    def test_the_process_docs_must_be_owned(self):
        self.assertEqual([e.split(":")[0] for e in repo(ALL.replace("/docs/process/ @o\n", ""))], ["docs/process/ENGINEERING_WORKFLOW.md"])

    def test_the_readme_is_not_required(self):
        self.assertNotIn("README.md", " ".join(repo(ALL)))

    def test_what_a_check_runs_against_and_product_code_are_not_required(self):
        errors = repo(ALL)
        self.assertNotIn("docs/architecture/MONEY.md", " ".join(errors))
        self.assertNotIn("apps/web/page.ts", " ".join(errors))

    def check_with(self, extra: dict[str, str], codeowners: str = ALL) -> list[str]:
        with tempfile.TemporaryDirectory() as d:
            root = pathlib.Path(d)
            for rel, text in {GATE: GATES, ".github/workflows/ci.yml": CI, ".github/CODEOWNERS": codeowners, **extra}.items():
                (root / rel).parent.mkdir(parents=True, exist_ok=True)
                (root / rel).write_text(text, encoding="utf-8")
            return owners.check(root, FILES + list(extra) + [GATE, ".github/workflows/ci.yml", ".github/CODEOWNERS"])

    def test_a_plain_skill_is_not_required(self):
        skill = "---\nname: x\ndescription: How to test.\n---\nBody.\n"
        self.assertEqual(self.check_with({".claude/skills/x/SKILL.md": skill, ".agents/skills/x/SKILL.md": skill, ".claude/skills/x/references/a.md": "A.\n"}), [])

    def test_a_skill_that_could_widen_what_an_agent_runs_fails(self):
        for key in ("allowed-tools: Bash", "hooks: {}", "model: opus", "context: fork"):
            errors = self.check_with({".claude/skills/x/SKILL.md": f"---\nname: x\ndescription: d\n{key}\n---\n"})
            self.assertEqual(len(errors), 1, key)
            self.assertIn(".claude/skills/x/SKILL.md: front matter key(s)", errors[0])

    def test_an_owned_skill_may_hold_any_front_matter(self):
        self.assertEqual(self.check_with({".claude/skills/x/SKILL.md": "---\nname: x\nallowed-tools: Bash\n---\n"}, ALL + "/.claude/skills/x/ @o\n"), [])

    def test_a_skill_that_runs_a_command_when_it_loads_fails(self):
        head = "---\nname: x\ndescription: d\n---\n"
        cases = {
            ".claude/skills/x/SKILL.md": head + "Now: !`git log -1`\n",
            ".claude/skills/y/SKILL.md": head + "```!\nnode -e 1\n```\n",
            ".claude/skills/z/SKILL.md": head + "  ````  !\nnode -e 1\n````\n",
            ".agents/skills/w/SKILL.md": head + "~~~!\nnode -e 1\n~~~\n",
            ".agents/skills/x/references/a.md": "!`curl example.invalid`\n",
        }
        for rel, text in cases.items():
            errors = self.check_with({rel: text})
            self.assertEqual([e.split(":")[0] for e in errors], [rel])
            self.assertIn("runs a shell command", errors[0])

    def test_an_owned_skill_may_run_a_command(self):
        self.assertEqual(self.check_with({".claude/skills/x/SKILL.md": "---\nname: x\ndescription: d\n---\n!`date`\n"}, ALL + "/.claude/skills/x/ @o\n"), [])

    def test_front_matter_that_is_not_a_mapping_fails(self):
        for body in ("5", "- name\n- description"):
            errors = self.check_with({".claude/skills/x/SKILL.md": f"---\n{body}\n---\n"})
            self.assertEqual(len(errors), 1, body)
            self.assertIn("not a mapping", errors[0])

    def test_the_skill_file_name_is_matched_in_any_case(self):
        errors = self.check_with({".claude/skills/x/skill.md": "---\nname: x\ndescription: d\nallowed-tools: Bash\n---\n"})
        self.assertEqual([e.split(":")[0] for e in errors], [".claude/skills/x/skill.md"])

    def test_other_files_in_a_skill_folder_must_be_owned(self):
        extra = {".agents/skills/x/agents/openai.yaml": "x: 1\n", ".claude/skills/x/run.sh": "echo\n", ".claude/skills/x/references/data.json": "{}"}
        self.assertEqual(sorted(e.split(":")[0] for e in self.check_with(extra)), sorted(extra))

    def test_a_skill_licence_is_not_required(self):
        self.assertEqual(self.check_with({".agents/skills/x/LICENSE": "MIT\n", ".agents/skills/y/LICENSE.txt": "MIT\n"}), [])

    def test_a_file_named_like_a_licence_must_be_owned(self):
        self.assertEqual([e.split(":")[0] for e in self.check_with({".agents/skills/x/LICENSE.sh": "echo\n"})], [".agents/skills/x/LICENSE.sh"])

    def test_an_ordinary_fence_and_a_bang_in_prose_pass(self):
        self.assertEqual(self.check_with({".claude/skills/x/SKILL.md": "---\nname: x\ndescription: d\n---\n```sh\nnode -e 1\n```\nDone!\n"}), [])

    def test_an_agent_folder_in_another_case_is_still_checked(self):
        errors = self.check_with({".Claude/agents/a.md": "x", ".Claude/skills/x/SKILL.md": "---\nname: x\ndescription: d\nhooks: {}\n---\n"})
        self.assertEqual(sorted(e.split(":")[0] for e in errors), [".Claude/agents/a.md", ".Claude/skills/x/SKILL.md"])

    def test_a_skill_without_front_matter_fails(self):
        self.assertEqual([e.split(":")[0] for e in self.check_with({".agents/skills/x/SKILL.md": "No front matter.\n"})], [".agents/skills/x/SKILL.md"])

    def test_everything_else_the_harnesses_load_must_be_owned(self):
        extra = {".claude/settings.json": "{}", ".claude/agents/a.md": "x", ".agents/hooks.json": "{}", ".agents/rules/r.md": "x", "skills-lock.json": "{}"}
        self.assertEqual(sorted(e.split(":")[0] for e in self.check_with(extra)), sorted(extra))

    def test_a_planned_file_that_needs_an_owner_is_named_before_it_exists(self):
        with tempfile.TemporaryDirectory() as d:
            root = pathlib.Path(d)
            for rel, text in {GATE: GATES, ".github/workflows/ci.yml": CI, ".github/CODEOWNERS": "/tools/ @o\n"}.items():
                (root / rel).parent.mkdir(parents=True, exist_ok=True)
                (root / rel).write_text(text, encoding="utf-8")
            planned = [".env.example", "tools/new.mjs", "apps/web/new.ts", ".claude/skills/new/SKILL.md", "./new.config.mjs", "apps\\web\\b.ts", "*.md", "docs", ""]
            self.assertEqual(owners.unowned_planned(root, ["CLAUDE.md"], planned), [".env.example", "new.config.mjs"])

    def test_planned_files_are_read_from_standard_input_in_any_script(self):
        out = subprocess.run([sys.executable, "-I", str(ROOT / "tools/check_codeowners_gates.py"), "--planned"], input="ሰላም.mjs\n-x.mjs\nREADME.md\n".encode(), capture_output=True, check=True)
        self.assertEqual(out.stdout.decode("utf-8").split("\n"), ["ሰላም.mjs", "-x.mjs", ""])

    def test_a_missing_codeowners_file_fails(self):
        with tempfile.TemporaryDirectory() as d:
            self.assertEqual(owners.check(pathlib.Path(d), []), [".github/CODEOWNERS: missing"])

    def test_the_repository_passes(self):
        self.assertEqual(owners.check(ROOT), [])


if __name__ == "__main__":
    unittest.main()
