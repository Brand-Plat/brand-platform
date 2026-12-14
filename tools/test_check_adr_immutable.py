"""Tests for tools/check_adr_immutable.py in a throwaway git repository.
Run: python3 -I tools/test_check_adr_immutable.py"""

import pathlib, shutil, subprocess, sys, tempfile, unittest

TOOL = pathlib.Path(__file__).resolve().parent / "check_adr_immutable.py"
ADR = "# 0001. Pick a queue\n\nStatus: {status}\n\n## Context\nWe need jobs.\n\n## Decision\n{decision}\n\n## Consequences\nOne less service.\n"


class AdrImmutable(unittest.TestCase):
    def setUp(self):
        self.dir = pathlib.Path(tempfile.mkdtemp())
        self.git("init", "-q")
        self.git("config", "user.email", "t@example.invalid")
        self.git("config", "user.name", "t")

    def tearDown(self):
        shutil.rmtree(self.dir, ignore_errors=True)

    def git(self, *a):
        subprocess.run(["git", *a], cwd=self.dir, check=True, capture_output=True)

    def commit(self, status, decision, header_extra=""):
        p = self.dir / "docs/adr/0001-pick-a-queue.md"
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(ADR.format(status=status, decision=decision).replace("\n\n## Context", header_extra + "\n\n## Context"), encoding="utf-8")
        self.git("add", "-A")
        self.git("commit", "-q", "-m", "x")

    def run_check(self):
        return subprocess.run([sys.executable, "-I", str(TOOL), "--base", "HEAD~1"], cwd=self.dir, capture_output=True, text=True)

    def test_changed_decision_of_accepted_adr_fails(self):
        self.commit("Accepted", "Use PostgreSQL.")
        self.commit("Accepted", "Use Redis.")
        r = self.run_check()
        self.assertEqual(r.returncode, 1)
        self.assertIn("'## Decision' of an accepted ADR changed", r.stdout)

    def test_header_change_of_accepted_adr_passes(self):
        self.commit("Accepted", "Use PostgreSQL.")
        self.commit("Superseded", "Use PostgreSQL.", "\nSuperseded by: ADR-0002")
        self.assertEqual(self.run_check().returncode, 0)

    def test_proposed_adr_may_change(self):
        self.commit("Proposed", "Use PostgreSQL.")
        self.commit("Proposed", "Use Redis.")
        self.assertEqual(self.run_check().returncode, 0)

    def test_deleted_accepted_adr_fails(self):
        self.commit("Accepted", "Use PostgreSQL.")
        self.git("rm", "-q", "docs/adr/0001-pick-a-queue.md")
        self.git("commit", "-q", "-m", "rm")
        self.assertIn("deleted or renamed", self.run_check().stdout)


if __name__ == "__main__":
    unittest.main()
