"""Tests for tools/tasks: the loader's rules, the deterministic selector and the generated files.
Run: python3 -I tools/tasks/test_tasks.py"""

import pathlib, shutil, sys, tempfile, unittest

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent.parent
sys.path.insert(0, str(HERE))
import check, load, next as next_task, render  # noqa: E402


def task(i, depends=(), status="planned", kind="task", stage="0"):
    return {"id": i, "kind": kind, "stage": stage, "title": f"title {i}", "status": status, "depends": list(depends)}


class Rules(unittest.TestCase):
    def errs(self, tasks):
        return "\n".join(load.validate(tasks))

    def test_valid_backlog_has_no_errors(self):
        self.assertEqual(load.validate([task("T0-001"), task("T0-002", ["T0-001"])]), [])

    def test_duplicate_id_fails(self):
        self.assertIn("duplicate id", self.errs([task("T0-001"), task("T0-001")]))

    def test_unknown_dependency_fails(self):
        self.assertIn("depends on unknown task T0-404", self.errs([task("T0-001", ["T0-404"])]))

    def test_cycle_fails(self):
        self.assertIn("dependency cycle", self.errs([task("T0-001", ["T0-002"]), task("T0-002", ["T0-001"])]))

    def test_done_task_with_open_dependency_fails(self):
        e = self.errs([task("T0-001"), task("T0-002", ["T0-001"], status="done")])
        self.assertIn("T0-002: is done but its dependency T0-001 is planned", e)

    def test_bad_status_kind_stage_and_field_fail(self):
        t = {**task("T0-001"), "status": "wip", "kind": "epic", "stage": "Z", "colour": "red"}
        e = self.errs([t])
        for needle in ("status must be", "kind must be", "stage must be", "unknown field 'colour'"):
            self.assertIn(needle, e)

    def test_bad_id_fails(self):
        self.assertIn("id does not match", self.errs([task("DA-004")]))

    def test_document_section_requirements_must_exist(self):
        good = {**task("T0-001"), "requirements": ["docs/STAGES.md#stage-definitions"]}
        file_gone = {**task("T0-002"), "requirements": ["docs/NOPE.md"]}
        heading_gone = {**task("T0-003"), "requirements": ["docs/STAGES.md#no-such-heading"]}
        errs = load.doc_ref_errors(ROOT, [good, file_gone, heading_gone])
        self.assertEqual(errs, ["T0-002: requirement docs/NOPE.md: no such file",
                                "T0-003: requirement docs/STAGES.md#no-such-heading: no such heading"])

    def test_requirement_ranges_expand(self):
        self.assertEqual(load.expand_requirements(["PAY-001..003", "LED-003 (refund posting)"]),
                         ["PAY-001", "PAY-002", "PAY-003", "LED-003"])


class Readiness(unittest.TestCase):
    def test_task_without_requirements_acceptance_or_verification_is_not_ready(self):
        errs = "\n".join(check.readiness([task("T0-001")], "0"))
        self.assertIn("T0-001: not ready, missing requirements (or an owned quality gate), acceptance, verification", errs)

    def test_owned_gate_counts_as_requirements_and_requirements_as_verification(self):
        a = {**task("T0-001"), "acceptance": "x", "verification": "y"}
        b = {**task("T0-002"), "acceptance": "x", "requirements": ["PAY-001"]}
        self.assertEqual(check.readiness([a, b], "0", owners={"T0-001"}), [])

    def test_a_task_over_six_requirements_needs_a_split_or_a_size_note(self):
        big = {**task("T0-001"), "acceptance": "x", "requirements": ["PAY-001..007"]}
        self.assertEqual(check.readiness([big], "0"), ["T0-001: 7 requirements is over 6; split it or record a size_note"])
        self.assertEqual(check.readiness([{**big, "size_note": "one vertical slice"}], "0"), [])

    def test_a_document_link_is_not_verification(self):
        a = {**task("T0-001"), "acceptance": "x", "requirements": ["docs/STAGES.md#stage-definitions"]}
        self.assertEqual(check.readiness([a], "0"), ["T0-001: not ready, missing verification"])

    def test_dependency_on_a_later_stage_fails(self):
        a = {**task("T0-001", ["TA-001"]), "acceptance": "x", "requirements": ["PAY-001"]}
        errs = check.readiness([a, task("TA-001", stage="A")], "0")
        self.assertEqual(errs, ["T0-001: depends on TA-001, which is in the later stage A"])

    def test_critical_path_is_the_longest_chain(self):
        tasks = [task("T0-001"), task("T0-002", ["T0-001"]), task("T0-003", ["T0-002"]), task("T0-009")]
        self.assertEqual(check.critical_path(tasks, "0"), ["T0-001", "T0-002", "T0-003"])


class Selector(unittest.TestCase):
    def test_only_tasks_with_done_dependencies_are_ready(self):
        tasks = [task("T0-001", status="claimed"), task("T0-002", ["T0-001"])]
        self.assertIsNone(next_task.pick(tasks, "0"))
        tasks[0]["status"] = "done"
        self.assertEqual(next_task.pick(tasks, "0")["id"], "T0-002")

    def test_external_items_and_later_stages_are_never_picked(self):
        tasks = [task("X-001", kind="external"), task("TA-001", stage="A")]
        self.assertIsNone(next_task.pick(tasks, "0"))

    def test_tie_break_prefers_the_longer_critical_path_then_the_id(self):
        # T0-002 unblocks a chain of two; T0-001 unblocks nothing. Both are wave 0.
        tasks = [task("T0-001"), task("T0-002"), task("T0-003", ["T0-002"]), task("T0-004", ["T0-003"])]
        self.assertEqual(next_task.pick(tasks, "0")["id"], "T0-002")
        self.assertEqual(next_task.pick([task("T0-009"), task("T0-005")], "0")["id"], "T0-005")

    def test_pick_is_deterministic_under_reordering(self):
        tasks = [task("T0-001"), task("T0-002"), task("T0-003", ["T0-002"])]
        self.assertEqual(next_task.pick(tasks, "0")["id"], next_task.pick(list(reversed(tasks)), "0")["id"])


class RealRepository(unittest.TestCase):
    def test_backlog_is_valid_and_generated_files_are_fresh(self):
        self.assertEqual(check.main(str(ROOT)), 0)

    def test_commit_hook_ids_equal_the_backlog_ids(self):
        self.assertEqual(load.index_ids(ROOT), load.task_ids(ROOT))

    def test_next_prints_non_ascii_titles_on_a_legacy_console(self):
        import os, subprocess
        env = {**os.environ, "PYTHONIOENCODING": "cp1252"}
        r = subprocess.run([sys.executable, "-I", str(HERE / "next.py")], cwd=ROOT, env=env, capture_output=True)
        self.assertNotIn(b"UnicodeEncodeError", r.stderr)
        self.assertIn(r.returncode, (0, 1))

    def test_stale_generated_file_is_reported(self):
        tmp = pathlib.Path(tempfile.mkdtemp())
        try:
            for rel in (load.BACKLOG, render.INDEX, render.STATUS, "docs/STAGES.md"):
                (tmp / rel).parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(ROOT / rel, tmp / rel)
            (tmp / render.INDEX).write_text("edited by hand\n", encoding="utf-8", newline="\n")
            self.assertEqual(render.stale(tmp, load.load(tmp)),
                             [f"{render.INDEX} is stale: run python3 -I tools/tasks/render.py"])
        finally:
            shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    unittest.main()
