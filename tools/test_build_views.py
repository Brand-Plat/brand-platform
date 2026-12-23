"""tools/build_views.py builds every view, and fails when one cannot be built (G-080, factory/decisions/FD-010.md)."""
import contextlib
import io
import subprocess
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import build_views  # noqa: E402

ROOT = HERE.parent


class BuildViews(unittest.TestCase):
    def test_a_builder_that_fails_fails_the_build_and_is_named(self):
        saved = dict(build_views.VIEWS)
        try:
            build_views.VIEWS.clear()
            build_views.VIEWS["docs/x.md"] = ("-c", "import sys; print('broken source'); sys.exit(3)")
            err = io.StringIO()
            with contextlib.redirect_stderr(err):
                self.assertEqual(build_views.main(), 1)
            self.assertIn("import sys; print('broken source'); sys.exit(3) exited 3", err.getvalue())
            self.assertIn("broken source", err.getvalue())
        finally:
            build_views.VIEWS.clear()
            build_views.VIEWS.update(saved)

    def test_every_view_is_ignored_by_git_and_has_a_builder(self):
        for view, command in build_views.VIEWS.items():
            self.assertTrue((ROOT / command[0]).is_file(), view)
            ignored = subprocess.run(["git", "check-ignore", "-q", view], cwd=ROOT)
            self.assertEqual(ignored.returncode, 0, f"{view} is a view, so .gitignore lists it")


if __name__ == "__main__":
    unittest.main()
