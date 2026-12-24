"""tools/catalogue.py keeps the catalogues one file per entry (factory/decisions/FD-010.md items 1 and 4)."""
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import catalogue  # noqa: E402

GOOD_INDEX = "# Software factory decisions\n\nEach decision is one file in [decisions/](decisions/).\n"


def repo(index=GOOD_INDEX, decisions=None, extra=()):
    root = Path(tempfile.mkdtemp())
    (root / "factory/decisions").mkdir(parents=True)
    (root / "factory/DECISIONS.md").write_text(index, encoding="utf-8")
    for name, text in (decisions or {"FD-001.md": "# FD-001: One\n"}).items():
        (root / "factory/decisions" / name).write_text(text, encoding="utf-8")
    for rel in extra:
        (root / rel).parent.mkdir(parents=True, exist_ok=True)
        (root / rel).write_text("gates: []\n", encoding="utf-8")
    return root


class Layout(unittest.TestCase):
    def test_the_layout_fd_010_set_up_passes(self):
        self.assertEqual(catalogue.layout_problems(repo(), ["factory/DECISIONS.md"], ["docs/testing/QUALITY_GATES.md"]), [])

    def test_a_decision_appended_to_the_index_fails_and_names_its_line(self):
        # how #94 and #95 conflicted: each added `## FD-NNN:` at the end of factory/DECISIONS.md
        problems = catalogue.layout_problems(repo(GOOD_INDEX + "\n## FD-013: Something new\n\nStatus: Accepted\n"), [], [])
        self.assertEqual(len(problems), 1)
        self.assertRegex(problems[0], r"^factory/DECISIONS\.md:5: a decision heading in the index")
        self.assertTrue(catalogue.layout_problems(repo(GOOD_INDEX + "### FD-013 notes\n"), [], []), "any heading level")
        self.assertEqual(catalogue.layout_problems(repo(GOOD_INDEX + "FD-013 is a link text, not a heading\n"), [], []), [])

    def test_a_retired_single_file_catalogue_fails(self):
        for rel in catalogue.RETIRED:
            problems = catalogue.layout_problems(repo(extra=[rel]), [], [])
            self.assertEqual(len(problems), 1, rel)
            self.assertIn(f"{rel}: the single-file catalogue is retired", problems[0])

    def test_a_misnamed_or_headless_decision_file_fails(self):
        problems = catalogue.layout_problems(repo(decisions={"FD-001.md": "# FD-001: One\n", "fd-2.md": "# FD-002: x\n", "FD-003.md": "Status: Accepted\n", "README.md": "index\n"}), [], [])
        self.assertEqual(len(problems), 2, problems)
        self.assertTrue(any(p.startswith("factory/decisions/fd-2.md: not a decision file") for p in problems), problems)
        self.assertTrue(any(p.startswith("factory/decisions/FD-003.md: must open with its heading `# FD-003: <title>`") for p in problems), problems)

    def test_a_committed_view_fails(self):
        views = ["docs/testing/QUALITY_GATES.md", "docs/product/TASKS.md"]
        problems = catalogue.layout_problems(repo(), ["docs/product/TASKS.md", "README.md"], views)
        self.assertEqual(problems, ["docs/product/TASKS.md: a built view is committed; git rm --cached it, since tools/build_views.py builds it (FD-010)"])



class Entries(unittest.TestCase):
    def test_an_entry_that_is_not_yaml_names_its_file(self):
        root = Path(tempfile.mkdtemp())
        (root / "docs/testing/gates").mkdir(parents=True)
        (root / "docs/testing/gates/G-001.yaml").write_text("id: G-001\ngate: a: b\n", encoding="utf-8")
        with self.assertRaisesRegex(SystemExit, r"^docs/testing/gates/G-001\.yaml: not valid YAML: "):
            catalogue.gates(root)

if __name__ == "__main__":
    unittest.main()
