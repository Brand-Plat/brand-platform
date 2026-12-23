"""Unit tests for tools/icm_walk_test.py."""

from __future__ import annotations

import pathlib
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import icm_walk_test as icm


class TestIcmWalkTest(unittest.TestCase):
    def test_gate_write_and_check_pass_and_fail(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            step_dir = pathlib.Path(tmp) / "01_baseline"
            icm.write_gate_file(step_dir, "pass", "All links resolved", task_id="T0-001")
            ok, msg = icm.check_gate_dir(step_dir)
            self.assertTrue(ok)
            self.assertEqual(msg, "pass")

            icm.write_gate_file(step_dir, "fail", "Missing SCREEN_API_MATRIX.md", task_id="T0-001")
            ok, msg = icm.check_gate_dir(step_dir)
            self.assertFalse(ok)
            self.assertIn("fail: Missing SCREEN_API_MATRIX.md", msg)

    def test_an_unbuilt_view_is_not_a_missing_file(self) -> None:
        # views are built on each checkout, never committed, so a fresh one has none (factory/decisions/FD-010.md item 2)
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            (root / "AGENTS.md").write_text("# Root\n", encoding="utf-8")
            (root / "docs" / "process").mkdir(parents=True)
            (root / "docs" / "process" / "context-routing-manifest.yaml").write_text(
                "task_types:\n"
                "  demo:\n"
                "    minimal_documents:\n"
                "    - AGENTS.md\n"
                "    - docs/process/current-status.md\n"
                "    - docs/process/not-a-view.md\n"
                "    lookup_documents:\n"
                "    - docs/testing/QUALITY_GATES.md\n",
                encoding="utf-8",
            )
            errs, _, _ = icm.run_walk_test(root, max_tokens=8000, strict_budget=False)
            self.assertEqual(errs, ["[task:demo] Bundle references missing path: docs/process/not-a-view.md"])

    def test_gate_missing_or_malformed_fails(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            step_dir = pathlib.Path(tmp) / "02_missing"
            step_dir.mkdir(parents=True)
            ok, _ = icm.check_gate_dir(step_dir)
            self.assertFalse(ok)

            (step_dir / "check.md").write_text("maybe\n", encoding="utf-8")
            ok, _ = icm.check_gate_dir(step_dir)
            self.assertFalse(ok)

    def test_walk_test_detects_missing_file_and_budget_overflow(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            (root / "AGENTS.md").write_text("# Root\n", encoding="utf-8")
            (root / "docs" / "process").mkdir(parents=True)
            (root / "docs" / "big.md").write_text("x" * 4000, encoding="utf-8")
            (root / "docs" / "process" / "context-routing-manifest.yaml").write_text(
                "task_types:\n"
                "  demo:\n"
                "    minimal_documents:\n"
                "    - AGENTS.md\n"
                "    - docs/big.md\n",
                encoding="utf-8",
            )
            errs, warns, bundles = icm.run_walk_test(root, max_tokens=500, strict_budget=False)
            self.assertEqual(errs, [])
            self.assertTrue(any("exceeds 500-token" in w for w in warns))
            self.assertGreater(bundles["task:demo"], 500)

            errs_strict, _, _ = icm.run_walk_test(root, max_tokens=500, strict_budget=True)
            self.assertTrue(any("exceeds 500-token" in e for e in errs_strict))

    def test_every_module_is_measured_and_lookup_documents_must_exist(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            (root / "AGENTS.md").write_text("# Root\n", encoding="utf-8")
            (root / "docs" / "process").mkdir(parents=True)
            for mod, size in (("small", 40), ("large", 4000)):
                (root / "docs" / "modules" / mod).mkdir(parents=True)
                (root / "docs" / "modules" / mod / "SPEC.md").write_text("x" * size, encoding="utf-8")
            (root / "docs" / "process" / "context-routing-manifest.yaml").write_text(
                "module_types:\n"
                "  demo:\n"
                "    modules: [small, large]\n"
                "    minimal_documents:\n"
                "    - docs/modules/<module>/SPEC.md\n"
                "    lookup_documents:\n"
                "    - docs/absent.md\n",
                encoding="utf-8",
            )
            errs, _, bundles = icm.run_walk_test(root, max_tokens=500, strict_budget=True)
            self.assertIn("module:demo(large)", bundles)
            self.assertTrue(any("module:demo(large)" in e and "exceeds 500-token" in e for e in errs))
            self.assertTrue(any("Lookup document missing: docs/absent.md" in e for e in errs))

    def test_whole_route_is_reported_for_every_module(self) -> None:
        routes = icm.route_tokens(icm.ROOT)
        self.assertIn("checkout", routes)
        task_only = icm.run_walk_test(icm.ROOT)[2]["task:module-implementation"]
        self.assertGreater(routes["checkout"], task_only)

    def test_live_repo_walk_test_passes(self) -> None:
        rc = icm.main(["--root", str(icm.ROOT), "--strict-budget"])
        self.assertEqual(rc, 0)


if __name__ == "__main__":
    unittest.main()
