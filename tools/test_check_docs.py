"""Tests for tools/check_docs.py: the real repository passes, and each check can fail.
Run: python3 -I tools/test_check_docs.py"""

import pathlib, shutil, subprocess, sys, tempfile, unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent


def run(root):
    return subprocess.run(
        [sys.executable, "-I", str(root / "tools/check_docs.py")],
        cwd=root, capture_output=True, text=True,
    )


class CheckDocs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = pathlib.Path(tempfile.mkdtemp())
        files = subprocess.run(
            ["git", "ls-files", "-co", "--exclude-standard"], cwd=ROOT,
            capture_output=True, text=True, check=True,
        ).stdout.splitlines()
        for f in files:
            if (ROOT / f).is_file():
                (cls.tmp / f).parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(ROOT / f, cls.tmp / f)
        subprocess.run(["git", "init", "-q"], cwd=cls.tmp, check=True)
        subprocess.run(["git", "add", "-A"], cwd=cls.tmp, check=True)

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def with_change(self, rel, append, track=True):
        path = self.tmp / rel
        original = path.read_text(encoding="utf-8") if path.exists() else None
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text((original or "") + append, encoding="utf-8", newline="\n")
        if track:
            subprocess.run(["git", "add", "-A"], cwd=self.tmp, check=True)
        try:
            return run(self.tmp)
        finally:
            if original is None:
                subprocess.run(["git", "rm", "-q", "--cached", rel], cwd=self.tmp, check=True)
                path.unlink()
            else:
                path.write_text(original, encoding="utf-8", newline="\n")

    def test_real_repository_passes(self):
        result = run(ROOT)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn("doc checks OK", result.stdout)

    def test_a_decision_appended_to_the_index_fails(self):
        # FD-010 item 4: check_docs runs catalogue.layout_problems, so the layout cannot drift back
        result = self.with_change("factory/DECISIONS.md", "\n## FD-099: Appended to the index\n\nStatus: Accepted\n")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("factory/DECISIONS.md:", result.stdout)
        self.assertIn("a decision heading in the index", result.stdout)

    def test_broken_link_fails(self):
        result = self.with_change("docs/ops/README.md", "\n[x](does-not-exist.md)\n")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("broken link does-not-exist.md", result.stdout)

    def test_missing_anchor_fails(self):
        result = self.with_change("docs/ops/README.md", "\n[x](README.md#no-such-heading)\n")
        self.assertIn("missing anchor #no-such-heading", result.stdout)

    def test_planned_link_is_allowed(self):
        result = self.with_change("docs/ops/README.md", "\n[x](later.md) (planned, AR-99)\n")
        self.assertNotIn("later.md", result.stdout)

    def test_forbidden_term_fails(self):
        result = self.with_change("docs/ops/README.md", "\nCreators upload creator-submitted content.\n")
        self.assertIn("forbidden term 'creator-submitted content'", result.stdout)

    def test_negated_forbidden_term_passes(self):
        result = self.with_change("docs/ops/README.md", "\nThere is no creator-submitted content.\n")
        self.assertNotIn("forbidden term", result.stdout)

    def test_uncovered_document_fails(self):
        result = self.with_change("stray/notes.md", "# Notes\n")
        self.assertIn("stray/notes.md: not covered by the path table", result.stdout)

    def test_historical_document_links_are_not_checked(self):
        result = self.with_change("docs/testing/VERIFICATION_LOG.md", "\n[old](gone.md)\n")
        self.assertNotIn("gone.md", result.stdout)


    def test_wrong_current_stage_fails(self):
        r = self.with_change("docs/ops/README.md", "\nThe current stage is A.\n")
        self.assertIn("says current stage A, docs/STAGES.md says 0", r.stdout)

    def test_wrong_gate_count_fails(self):
        r = self.with_change("docs/ops/README.md", "\nWe run 3 quality gates.\n")
        self.assertIn("docs/ops/README.md:", r.stdout)
        self.assertIn("says 3 quality gates", r.stdout)

    def test_wrong_adr_range_fails(self):
        r = self.with_change("docs/ops/README.md", "\nADRs `0001`–`0002` exist.\n")
        self.assertIn("says ADRs end at 0002", r.stdout)

    def test_missing_tool_fails_and_planned_tool_passes(self):
        r = self.with_change("docs/ops/README.md", "\nRun `python3 -I tools/gone_validation.py`.\n")
        self.assertIn("names tools/gone_validation.py, which does not exist", r.stdout)
        r = self.with_change("docs/ops/README.md", "\nPlanned: `tools/future.py` (T0-099).\n")
        self.assertEqual(r.returncode, 0, r.stdout)

    def test_retired_path_fails(self):
        r = self.with_change("docs/ops/README.md", "\nSee docs/context/DECISIONS.md.\n")
        self.assertIn('"docs/context" is retired', r.stdout)

    def test_an_index_page_states_no_unchecked_total(self):
        out = self.with_change("docs/api/README.md", "\nThe surface has 345 routes across all 13 contract files.\n").stdout
        self.assertIn("docs/api/README.md", out)
        self.assertIn("hand-typed count '345 routes'", out)
        self.assertIn("hand-typed count 'all 13 contract files'", out)

    def test_the_adr_index_is_checked_but_adrs_are_not(self):
        out = self.with_change("docs/adr/README.md", "\nNumbers run `0001`–`0007`.\n").stdout
        self.assertIn("docs/adr/README.md", out)
        self.assertIn("says ADRs end at 0007", out)

    def test_count_error_names_the_full_path(self):
        r = self.with_change("docs/README.md", "\nThere are 2 codes.\n")
        self.assertIn("docs/README.md: says 2 codes", r.stdout)

    def test_business_rule_without_a_real_owner_key_or_status_fails(self):
        row = "\n| BR-ZZZ-001 | A rule | 0 | nowhere | NO_SUCH_KEY | MAYBE |\n"
        out = self.with_change("docs/product/BUSINESS_RULES.md", row).stdout
        self.assertIn("BR-ZZZ-001: owner 'nowhere' is not one module", out)
        self.assertIn("BR-ZZZ-001: config key NO_SUCH_KEY is not in CONFIG_CATALOGUE.md", out)
        self.assertIn("BR-ZZZ-001: status 'MAYBE' is not a status word", out)

    def test_decided_needs_the_founder_and_a_date(self):
        out = self.with_change("docs/product/BUSINESS_RULES.md", "\n| BR-ZZZ-002 | A rule | 0 | checkout | — | DECIDED |\n").stdout
        self.assertIn("BR-ZZZ-002: status 'DECIDED' is not a status word", out)
        ok = self.with_change("docs/product/BUSINESS_RULES.md", "\n| BR-ZZZ-003 | A rule | 0 | checkout | — | DECIDED (founder, 2026-12-14) |\n").stdout
        self.assertNotIn("BR-ZZZ-003", ok)

    def test_crlf_file_fails(self):
        path = self.tmp / "docs/ops/README.md"
        original = path.read_bytes()
        try:
            path.write_bytes(original.replace(b"\n", b"\r\n"))
            r = run(self.tmp)
            self.assertIn("docs/ops/README.md: has CRLF line endings", r.stdout)
        finally:
            path.write_bytes(original)

if __name__ == "__main__":
    unittest.main()
