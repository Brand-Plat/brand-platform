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


class FounderReset(unittest.TestCase):
    """A change that appends a founder-approved reset entry may rewrite and delete accepted ADRs; nothing else may."""
    ENTRY = "- **2026-12-15 — founder approves an ADR reset.** Renumbered.\n"

    def setUp(self):
        self.dir = pathlib.Path(tempfile.mkdtemp())
        for a in (("init", "-q"), ("config", "user.email", "t@example.invalid"), ("config", "user.name", "t")):
            subprocess.run(["git", *a], cwd=self.dir, check=True, capture_output=True)
        self.write("docs/process/authority.md", HistoricalAppendOnly.AUTH)
        self.write("docs/testing/VERIFICATION_LOG.md", "# Log\n\n- 2026-12-01 T0-001: passed\n")
        self.write("docs/adr/0001-pick-a-queue.md", ADR.format(status="Accepted", decision="Use PostgreSQL."))
        self.commit()

    def tearDown(self):
        shutil.rmtree(self.dir, ignore_errors=True)

    def write(self, rel, text):
        (self.dir / rel).parent.mkdir(parents=True, exist_ok=True)
        (self.dir / rel).write_text(text, encoding="utf-8", newline="\n")

    def commit(self):
        for a in (("add", "-A"), ("commit", "-q", "-m", "x")):
            subprocess.run(["git", *a], cwd=self.dir, check=True, capture_output=True)

    def run_check(self):
        return subprocess.run([sys.executable, "-I", str(TOOL), "--base", "HEAD~1"], cwd=self.dir, capture_output=True, text=True)

    def test_rewrite_and_delete_pass_with_a_new_reset_entry(self):
        self.write("docs/testing/VERIFICATION_LOG.md", "# Log\n\n- 2026-12-01 T0-001: passed\n" + self.ENTRY)
        (self.dir / "docs/adr/0001-pick-a-queue.md").unlink()
        self.write("docs/adr/0001-use-postgresql.md", ADR.format(status="Accepted", decision="Use PostgreSQL only."))
        self.commit()
        self.assertEqual(self.run_check().returncode, 0)

    def test_an_old_reset_entry_does_not_open_a_later_change(self):
        self.write("docs/testing/VERIFICATION_LOG.md", "# Log\n\n- 2026-12-01 T0-001: passed\n" + self.ENTRY)
        self.commit()
        self.write("docs/adr/0001-pick-a-queue.md", ADR.format(status="Accepted", decision="Use Redis."))
        self.commit()
        r = self.run_check()
        self.assertEqual(r.returncode, 1)
        self.assertIn("'## Decision' of an accepted ADR changed", r.stdout)

    def test_a_second_reset_entry_is_refused(self):
        self.write("docs/testing/VERIFICATION_LOG.md", "# Log\n\n- 2026-12-01 T0-001: passed\n" + self.ENTRY)
        self.commit()
        self.write("docs/testing/VERIFICATION_LOG.md", "# Log\n\n- 2026-12-01 T0-001: passed\n" + self.ENTRY + self.ENTRY)
        self.write("docs/adr/0001-pick-a-queue.md", ADR.format(status="Accepted", decision="Use Redis."))
        self.commit()
        self.assertEqual(self.run_check().returncode, 1)

    def test_the_reset_does_not_open_the_historical_record(self):
        self.write("docs/testing/VERIFICATION_LOG.md", "# Log\n\n- 2026-12-01 T0-001: failed\n" + self.ENTRY)
        self.write("docs/adr/0001-pick-a-queue.md", ADR.format(status="Accepted", decision="Use Redis."))
        self.commit()
        r = self.run_check()
        self.assertEqual(r.returncode, 1)
        self.assertIn("historical record changed", r.stdout)

    def test_an_entry_without_the_exact_wording_does_not_open_it(self):
        self.write("docs/testing/VERIFICATION_LOG.md", "# Log\n\n- 2026-12-01 T0-001: passed\n- **2026-12-15 — founder approves a reset.**\n")
        self.write("docs/adr/0001-pick-a-queue.md", ADR.format(status="Accepted", decision="Use Redis."))
        self.commit()
        self.assertEqual(self.run_check().returncode, 1)


class FounderMoveOut(unittest.TestCase):
    """A founder move entry appended in the same change may delete exactly the accepted ADRs it names, nothing more."""
    ENTRY = "- **2026-12-16 — founder moves ADR-0001 out of docs/adr.** Not about the platform.\n"
    BASE_LOG = "# Log\n\n- 2026-12-01 T0-001: passed\n"

    setUp, tearDown, write, commit, run_check = (FounderReset.setUp, FounderReset.tearDown, FounderReset.write,
                                                 FounderReset.commit, FounderReset.run_check)

    def test_deleting_a_named_adr_passes(self):
        self.write("docs/testing/VERIFICATION_LOG.md", self.BASE_LOG + self.ENTRY)
        (self.dir / "docs/adr/0001-pick-a-queue.md").unlink()
        self.commit()
        self.assertEqual(self.run_check().returncode, 0)

    def test_deleting_without_the_entry_is_refused(self):
        (self.dir / "docs/adr/0001-pick-a-queue.md").unlink()
        self.commit()
        r = self.run_check()
        self.assertEqual(r.returncode, 1)
        self.assertIn("accepted ADR was deleted or renamed", r.stdout)

    def test_an_adr_the_entry_does_not_name_stays_protected(self):
        self.write("docs/adr/0002-pick-a-cache.md", ADR.format(status="Accepted", decision="No cache."))
        self.commit()
        self.write("docs/testing/VERIFICATION_LOG.md", self.BASE_LOG + self.ENTRY)
        (self.dir / "docs/adr/0002-pick-a-cache.md").unlink()
        self.commit()
        r = self.run_check()
        self.assertEqual(r.returncode, 1)
        self.assertIn("0002-pick-a-cache.md: accepted ADR was deleted", r.stdout)

    def test_the_entry_does_not_allow_a_rewrite(self):
        self.write("docs/testing/VERIFICATION_LOG.md", self.BASE_LOG + self.ENTRY)
        self.write("docs/adr/0001-pick-a-queue.md", ADR.format(status="Accepted", decision="Use Redis."))
        self.commit()
        r = self.run_check()
        self.assertEqual(r.returncode, 1)
        self.assertIn("'## Decision' of an accepted ADR changed", r.stdout)

    def test_an_entry_already_on_the_base_opens_nothing(self):
        self.write("docs/testing/VERIFICATION_LOG.md", self.BASE_LOG + self.ENTRY)
        self.commit()
        (self.dir / "docs/adr/0001-pick-a-queue.md").unlink()
        self.commit()
        self.assertEqual(self.run_check().returncode, 1)


class HistoricalAppendOnly(unittest.TestCase):
    AUTH = ("| Pattern | Class |\n|---|---|\n| `docs/ops/incidents/postmortem-template.md` | template |\n"
            "| `docs/ops/incidents/*.md` | historical |\n| `docs/testing/VERIFICATION_LOG.md` | historical |\n")

    def setUp(self):
        self.dir = pathlib.Path(tempfile.mkdtemp())
        for a in (("init", "-q"), ("config", "user.email", "t@example.invalid"), ("config", "user.name", "t")):
            self.git(*a)
        self.write("docs/process/authority.md", self.AUTH)
        self.write("docs/testing/VERIFICATION_LOG.md", "# Log\n\n- 2026-12-01 T0-001: passed\n")
        self.commit()

    def tearDown(self):
        shutil.rmtree(self.dir, ignore_errors=True)

    def git(self, *a):
        subprocess.run(["git", *a], cwd=self.dir, check=True, capture_output=True)

    def write(self, rel, text):
        (self.dir / rel).parent.mkdir(parents=True, exist_ok=True)
        (self.dir / rel).write_text(text, encoding="utf-8", newline="\n")

    def commit(self):
        self.git("add", "-A")
        self.git("commit", "-q", "-m", "x")

    def run_check(self):
        return subprocess.run([sys.executable, "-I", str(TOOL), "--base", "HEAD~1"], cwd=self.dir, capture_output=True, text=True)

    def test_an_entry_added_at_the_end_passes(self):
        self.write("docs/testing/VERIFICATION_LOG.md", "# Log\n\n- 2026-12-01 T0-001: passed\n- 2026-12-02 T0-002: passed\n")
        self.commit()
        self.assertEqual(self.run_check().returncode, 0)

    def test_an_edited_entry_fails(self):
        self.write("docs/testing/VERIFICATION_LOG.md", "# Log\n\n- 2026-12-01 T0-001: failed\n")
        self.commit()
        r = self.run_check()
        self.assertEqual(r.returncode, 1)
        self.assertIn("VERIFICATION_LOG.md: a historical record changed", r.stdout)

    def test_templates_and_subfolders_follow_the_table(self):
        # first match wins (the template is not a record) and * stays in one folder
        self.write("docs/ops/incidents/postmortem-template.md", "# Template\n")
        self.write("docs/ops/incidents/archive/README.md", "# Old\n")
        self.commit()
        self.write("docs/ops/incidents/postmortem-template.md", "# Better template\n")
        self.write("docs/ops/incidents/archive/README.md", "# Older\n")
        self.commit()
        self.assertEqual(self.run_check().returncode, 0, self.run_check().stdout)

    def test_a_deleted_record_fails(self):
        self.git("rm", "-q", "docs/testing/VERIFICATION_LOG.md")
        self.git("commit", "-q", "-m", "rm")
        self.assertIn("deleted or renamed", self.run_check().stdout)


if __name__ == "__main__":
    unittest.main()
