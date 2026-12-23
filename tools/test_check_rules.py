"""Tests for tools/check_rules.py. Run: python3 -I tools/test_check_rules.py"""
import importlib.util
import tempfile
import unittest
from pathlib import Path

SPEC = importlib.util.spec_from_file_location("check_rules", Path(__file__).resolve().parent / "check_rules.py")
cr = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(cr)

TQ = "export const RULES = {\n  'TQ-001': { title: 'a', suppressible: false },\n  'TQ-002': { title: 'b', suppressible: false },\n}\n"
SKILL = "---\nname: demo\ndescription: Use when writing a demo.\n---\n# Demo\nFollow R-TEST-001 and R-TEST-002.\n## By stage\n| Stage | Apply |\n|---|---|\n| [0] | the demo |\n## Project binding\nSee docs/testing/TESTING_GUIDE.md.\n"


def rule(rid, **extra):
    base = {"id": rid, "rule": "Do the thing.", "source": "Khorikov ch. 1", "stage": "0", "skills": ["demo"],
            "enforcement": {"kind": "gate", "gate": "G-058", "check": "TQ-001"}}
    base.update(extra)
    return base


class CheckRules(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        (self.root / "docs/testing").mkdir(parents=True)
        (self.root / "tools").mkdir()
        (self.root / "docs/testing/gates").mkdir()
        for gid in ("G-058", "G-034"):
            (self.root / f"docs/testing/gates/{gid}.yaml").write_text(f"id: {gid}\n", encoding="utf-8")
        (self.root / "tools/check-test-quality.mjs").write_text(TQ, encoding="utf-8")
        self.skill("demo", SKILL)

    def tearDown(self):
        self.tmp.cleanup()

    def skill(self, name, text):
        directory = self.root / ".claude/skills" / name
        directory.mkdir(parents=True, exist_ok=True)
        (directory / "SKILL.md").write_text(text, encoding="utf-8")

    def good_rules(self):
        return [rule("R-TEST-001"), rule("R-TEST-002", enforcement={"kind": "gate", "gate": "G-058", "check": "TQ-002"})]

    def rules_problems(self, rules):
        return cr.check_rules(rules, self.root)

    def test_symlinked_third_party_skill_is_not_checked(self):
        elsewhere = self.root / "elsewhere/third-party"
        elsewhere.mkdir(parents=True)
        (elsewhere / "SKILL.md").write_text("no frontmatter at all", encoding="utf-8")
        link = self.root / ".claude/skills/third-party"
        try:
            link.symlink_to(elsewhere, target_is_directory=True)
        except OSError:
            self.skipTest("symlinks are not permitted on this machine")
        self.assertEqual([p.name for p in cr.skill_dirs(self.root)], ["demo"])
        self.assertEqual(cr.check_rules(self.good_rules(), self.root), [])

    def test_consistent_register_has_no_problems(self):
        rules = self.good_rules()
        self.assertEqual(cr.check_rules(rules, self.root), [])
        self.assertEqual(cr.check_skills(rules, self.root), [])

    def test_unknown_gate_fails(self):
        rules = self.good_rules()
        rules[0]["enforcement"] = {"kind": "gate", "gate": "G-999"}
        self.assertTrue(any("G-999" in p for p in self.rules_problems(rules)))

    def test_unknown_check_fails(self):
        rules = self.good_rules()
        rules[0]["enforcement"] = {"kind": "gate", "gate": "G-058", "check": "TQ-099"}
        self.assertTrue(any("TQ-099" in p for p in self.rules_problems(rules)))

    def test_unclaimed_implemented_check_fails(self):
        problems = self.rules_problems([self.good_rules()[0]])
        self.assertTrue(any("TQ-002" in p and "no rule claims" in p for p in problems))

    def test_rule_without_enforcement_fails(self):
        rules = self.good_rules()
        rules[0]["enforcement"] = {}
        self.assertTrue(any("enforcement kind" in p for p in self.rules_problems(rules)))

    def test_review_rule_needs_a_checklist(self):
        rules = self.good_rules()
        rules[0]["enforcement"] = {"kind": "review", "checklist": "ok?"}
        self.assertTrue(any("checklist" in p for p in self.rules_problems(rules)))

    def test_missing_skill_fails(self):
        rules = self.good_rules()
        rules[0]["skills"] = ["ghost"]
        self.assertTrue(any("ghost" in p for p in self.rules_problems(rules)))

    def test_duplicate_and_malformed_ids_fail(self):
        rules = self.good_rules() + [rule("R-TEST-001"), rule("bad-id")]
        problems = self.rules_problems(rules)
        self.assertTrue(any("duplicate" in p for p in problems))
        self.assertTrue(any("bad-id" in p for p in problems))

    def test_skill_without_project_binding_fails(self):
        self.skill("demo", SKILL.replace("## Project binding", "## Notes"))
        self.assertTrue(any("Project binding" in p for p in cr.check_skills(self.good_rules(), self.root)))

    def test_skill_description_must_start_with_use_when(self):
        self.skill("demo", SKILL.replace("Use when writing a demo.", "A demo skill."))
        self.assertTrue(any("Use when" in p for p in cr.check_skills(self.good_rules(), self.root)))

    def test_a_description_names_situations_not_repository_paths(self):
        for path in ("docs/testing/TESTING_GUIDE.md", "tools/", ".claude/skills", "./docs/x.md", "apps/web"):
            with self.subTest(path=path):
                self.skill("demo", SKILL.replace("Use when writing a demo.", f"Use when writing a demo in {path}."))
                errors = cr.check_skills(self.good_rules(), self.root)
                self.assertTrue(any(f"names the repository path {path}" in e for e in errors), errors)
        self.skill("demo", SKILL.replace("Use when writing a demo.", "Use when a demo mocks next/headers or try/catch and I/O."))
        self.assertFalse(any("repository path" in e for e in cr.check_skills(self.good_rules(), self.root)), "words and imports are not paths")

    def test_skill_name_must_match_directory(self):
        self.skill("demo", SKILL.replace("name: demo", "name: other"))
        self.assertTrue(any("directory name" in p for p in cr.check_skills(self.good_rules(), self.root)))

    def test_skill_must_name_each_of_its_rules(self):
        self.skill("demo", SKILL.replace(" and R-TEST-002", ""))
        self.assertTrue(any("R-TEST-002" in p and "never names it" in p for p in cr.check_skills(self.good_rules(), self.root)))

    def test_skill_may_not_name_an_unknown_rule(self):
        self.skill("demo", SKILL + "Also R-TEST-777.\n")
        self.assertTrue(any("R-TEST-777" in p for p in cr.check_skills(self.good_rules(), self.root)))

    def test_skill_with_no_rules_fails(self):
        self.skill("orphan", SKILL.replace("name: demo", "name: orphan").replace("R-TEST-001 and R-TEST-002", "nothing"))
        self.assertTrue(any("orphan" in p and "no rule" in p for p in cr.check_skills(self.good_rules(), self.root)))

    def test_broken_reference_link_fails(self):
        self.skill("demo", SKILL + "See [more](references/missing.md).\n")
        self.assertTrue(any("references/missing.md" in p for p in cr.check_skills(self.good_rules(), self.root)))

    def test_skill_without_by_stage_table_fails(self):
        self.skill("demo", SKILL.replace("## By stage", "## Stages"))
        self.assertTrue(any("By stage" in p for p in cr.check_skills(self.good_rules(), self.root)))

    def test_rule_from_a_later_stage_needs_its_row(self):
        rules = [rule("R-TEST-001", stage="B"), rule("R-TEST-002", enforcement={"kind": "gate", "gate": "G-058", "check": "TQ-002"})]
        self.assertTrue(any("R-TEST-001" in p and "[B]" in p for p in cr.check_skills(rules, self.root)))
        self.skill("demo", SKILL.replace("| [0] | the demo |", "| [0] | the demo |\n| [B] | later |"))
        self.assertEqual(cr.check_skills(rules, self.root), [])

    def test_render_lists_every_rule(self):
        text = cr.render(self.good_rules())
        self.assertIn("| R-TEST-001 |", text)
        self.assertIn("2 rules; 2 enforced by a gate and 0 by review.", text)


if __name__ == "__main__":
    unittest.main()
