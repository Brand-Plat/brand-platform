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
    ROLES = {"owner": "builder agent", "approver": "founder"}
    RUN = "`pnpm test -- payments`"

    def ready(self, i, **fields):
        return {**task(i), **self.ROLES, "acceptance": "x", "verification": self.RUN, **fields}

    def test_task_without_requirements_acceptance_or_verification_is_not_ready(self):
        errs = "\n".join(check.readiness([task("T0-001")], "0"))
        self.assertIn("T0-001: not ready, missing owner, approver, acceptance, verification (a command in backticks, "
                      "or a Human: step), requirements (or an owned quality gate)", errs)

    def test_owned_gate_counts_as_requirements(self):
        a = self.ready("T0-001")
        b = self.ready("T0-002", requirements=["PAY-001"])
        self.assertEqual(check.readiness([a, b], "0", owners={"T0-001"}), [])
        self.assertIn("requirements", "\n".join(check.readiness([a], "0")))

    def test_verification_must_be_a_command_or_a_human_step(self):
        for text in ("Tests", "CI run", "Vitest", "", "Human:", "Human: ok", "See `docs/STAGES.md`",
                     "Tests for `G-040`", "``"):
            errs = check.readiness([self.ready("T0-001", requirements=["PAY-001"], verification=text)], "0")
            self.assertEqual(errs, ["T0-001: not ready, missing verification (a command in backticks, or a Human: step)"], text)
        for text in ("`bash tests/sql/run.sh` exits 0", "Human: the founder records approval in VERIFICATION_LOG.md"):
            self.assertEqual(check.readiness([self.ready("T0-001", requirements=["PAY-001"], verification=text)], "0"), [])

    def test_spikes_and_external_items_are_checked_too(self):
        spike = {**task("S-001", kind="spike"), **self.ROLES}
        self.assertIn("S-001: not ready, missing acceptance, verification", "\n".join(check.readiness([spike], "0")))
        external = {**task("X-001", kind="external"), "approver": "founder"}
        self.assertEqual(check.readiness([external], "0"), ["X-001: not ready, missing owner, acceptance, needed_by"])

    def test_backlog_defaults_fill_in_the_roles(self):
        import tempfile
        tmp = pathlib.Path(tempfile.mkdtemp())
        (tmp / "docs/product/tasks").mkdir(parents=True)
        (tmp / "docs/product/tasks/T0-001.yaml").write_text(
            "{id: T0-001, kind: task, stage: '0', title: t, status: planned, depends: [], approver: someone}\n", encoding="utf-8")
        t = load.load(tmp)[0]
        self.assertEqual((t["owner"], t["approver"]), ("builder agent", "someone"))

    def test_a_task_file_is_named_by_its_id_and_holds_one_task(self):
        import tempfile
        tmp = pathlib.Path(tempfile.mkdtemp())
        folder = tmp / "docs/product/tasks"
        folder.mkdir(parents=True)
        (folder / "README.md").write_text("# Backlog\n", encoding="utf-8")
        (folder / "T0-001.yaml").write_text("{id: T0-002, kind: task, stage: '0', title: t, status: planned, depends: []}\n", encoding="utf-8")
        (folder / "notes.yaml").write_text("{}\n", encoding="utf-8")
        (folder / "T0-003.yaml").write_text("- {id: T0-003}\n", encoding="utf-8")
        with self.assertRaises(ValueError) as e:
            load.load(tmp)
        self.assertEqual(str(e.exception).splitlines(), [
            "docs/product/tasks/T0-001.yaml: id is 'T0-002'; a task file is named by its task's id",
            "docs/product/tasks/T0-003.yaml: must be one mapping",
            "docs/product/tasks/notes.yaml: not a task file; name it <task id>.yaml",
        ])
        self.assertEqual(load.plain_task_ids(tmp), {"T0-001", "T0-003"}, "ids come from the file names alone")

    def test_a_task_file_that_is_not_yaml_names_its_file(self):
        import tempfile
        tmp = pathlib.Path(tempfile.mkdtemp())
        (tmp / "docs/product/tasks").mkdir(parents=True)
        (tmp / "docs/product/tasks/T0-001.yaml").write_text("id: T0-001\nstatus: a: b\n", encoding="utf-8")
        with self.assertRaisesRegex(ValueError, r"^docs/product/tasks/T0-001\.yaml: not valid YAML: "):
            load.load(tmp)

    def test_a_branch_from_before_the_split_is_told_to_merge_main(self):
        import tempfile
        with self.assertRaisesRegex(ValueError, "needs origin/main merged into it"):
            load.load(pathlib.Path(tempfile.mkdtemp()))

    def test_a_verification_command_needs_the_task_that_creates_it(self):
        scaffold, stack = self.ready("T0-010", requirements=["X"]), self.ready("T0-027", requirements=["X"])
        stack["depends"] = ["T0-010"]
        uses = self.ready("T0-041", requirements=["INV-001"], verification="`pnpm test -- inventory` passes")
        self.assertEqual(check.readiness([scaffold, stack, uses], "0"),
                         ["T0-041: its verification needs the pnpm workspace, so it must depend on T0-010",
                          "T0-041: its verification needs the test stack, so it must depend on T0-027"])
        uses["depends"] = ["T0-027"]
        self.assertEqual(check.readiness([scaffold, stack, uses], "0"), [])

    def test_the_harness_rule_reads_every_command_and_pnpm_flags(self):
        scaffold, stack = self.ready("T0-010", requirements=["X"]), self.ready("T0-027", requirements=["X"])
        stack["depends"] = ["T0-010"]
        for v in ("`pnpm install && pnpm test` passes", "`pnpm -r test` passes", "`pnpm --filter web test` passes",
                  "`pnpm vitest run` passes", "`pnpm exec vitest` passes", "`pnpm run test` passes",
                  "`pnpm turbo run test` passes", "`pnpm --filter web run test` passes", "`pnpm run -r test` passes",
                  "`pnpm exec turbo run test` passes"):
            uses = {**self.ready("T0-041", requirements=["INV-001"], verification=v), "depends": ["T0-010"]}
            self.assertEqual(check.readiness([scaffold, stack, uses], "0"),
                             ["T0-041: its verification needs the test stack, so it must depend on T0-027"], v)
        uses = {**self.ready("T0-041", requirements=["INV-001"], verification="`pnpm testing-library-check` passes"),
                "depends": ["T0-010"]}
        self.assertEqual(check.readiness([scaffold, stack, uses], "0"), [])

    def test_a_requirement_is_an_id_or_an_existing_path(self):
        import tempfile
        tmp = pathlib.Path(tempfile.mkdtemp())
        (tmp / "docs").mkdir()
        (tmp / "docs/schema.sql").write_text("select 1;\n", encoding="utf-8")
        rows = [{**task("T0-001"), "requirements": ["INV-001", "LED-003 (refund posting)", "CAT-001..004", "docs/schema.sql"]}]
        self.assertEqual(load.doc_ref_errors(tmp, rows), [])
        rows = [{**task("T0-001"), "requirements": ["'docs/schema.sql'", "docs/gone.sql"]}]
        self.assertEqual(load.doc_ref_errors(tmp, rows), [
            "T0-001: requirement \"'docs/schema.sql'\" is neither a requirement ID nor a path under docs/",
            "T0-001: requirement docs/gone.sql: no such file"])

    def test_the_factory_decision_record_is_the_one_path_outside_docs(self):
        import tempfile
        tmp = pathlib.Path(tempfile.mkdtemp())
        (tmp / "factory").mkdir()
        (tmp / "factory/DECISIONS.md").write_text("# FD-001\n", encoding="utf-8")
        (tmp / "factory/factory.yaml").write_text("x: 1\n", encoding="utf-8")
        self.assertEqual(load.doc_ref_errors(tmp, [{**task("T0-001"), "requirements": ["factory/DECISIONS.md"]}]), [])
        self.assertEqual(load.doc_ref_errors(tmp, [{**task("T0-001"), "requirements": ["factory/factory.yaml"]}]), [
            "T0-001: requirement 'factory/factory.yaml' is neither a requirement ID nor a path under docs/"])

    def test_a_merge_note_lists_exactly_the_waiting_tasks(self):
        doc = {**task("T0-064"), "depends_note": "Documentation task: it must merge before T0-041, which depends on it."}
        self.assertEqual(check.note_errors([doc, task("T0-041", ["T0-064"])]), [])
        self.assertEqual(check.note_errors([doc, task("T0-041", ["T0-064"]), task("T0-042", ["T0-064"])]),
                         ["T0-064: depends_note lists the tasks that wait for it, but they are T0-041, T0-042"])

    def test_a_stage_has_one_exit_task(self):
        a, b, c = self.ready("T0-001"), self.ready("T0-002"), self.ready("T0-050")
        self.assertEqual(check.exit_errors([a, b, c], "0"),
                         ["stage 0 has 3 tasks nothing depends on (T0-001, T0-002, T0-050); "
                          "the exit task must depend on every other task of the stage"])
        c["depends"] = ["T0-001", "T0-002"]
        self.assertEqual(check.exit_errors([a, b, c], "0"), [])

    def test_an_unreadable_screen_stage_is_an_error(self):
        import tempfile
        tmp = pathlib.Path(tempfile.mkdtemp())
        (tmp / "docs/ux").mkdir(parents=True)
        (tmp / "docs/ux/BACKOFFICE_SCREENS.md").write_text(
            "| BO-001 | Sign in | x | y | z | IDN | 0 |\n| BO-002 | Dash | x | y | z | ORD | 0 and A |\n", encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "cannot read the stage of BO-002"):
            check.screens(tmp)

    def test_screens_belong_to_the_stage_the_register_gives_them(self):
        register = {"BO-001": ["0"], "BO-002": ["0", "A"], "BO-003": ["B"]}
        a = self.ready("TA-001", requirements=["BO-001..003"])
        a["stage"] = "A"
        errs = check.screen_errors([a], "0", register)
        self.assertIn("TA-001: BO-001 is tagged 0, not stage A", errs)
        self.assertIn("TA-001: BO-003 is tagged B, not stage A", errs)
        self.assertNotIn("TA-001: BO-002 is tagged 0 / A, not stage A", errs)
        self.assertIn("BO-001: first tagged for stage 0, but no stage 0 task lists it in its requirements", errs)
        zero = self.ready("T0-081", requirements=["BO-001", "BO-002"])
        self.assertEqual(check.screen_errors([zero], "0", register), [])

    def test_the_real_register_parses(self):
        register = check.screens(ROOT)
        self.assertEqual(register["BO-006"], ["A", "B"])
        self.assertEqual(len(register), 50)

    def test_a_task_over_six_requirements_needs_a_split_or_a_size_note(self):
        big = self.ready("T0-001", requirements=["PAY-001..007"])
        self.assertEqual(check.readiness([big], "0"), ["T0-001: 7 requirements is over 6; split it or record a size_note"])
        self.assertEqual(check.readiness([{**big, "size_note": "one vertical slice"}], "0"), [])

    def test_dependency_on_a_later_stage_fails(self):
        a = {**self.ready("T0-001", requirements=["PAY-001"]), "depends": ["TA-001"]}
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
        # T0-002 unblocks a chain of two; T0-001 unblocks nothing.
        tasks = [task("T0-001"), task("T0-002"), task("T0-003", ["T0-002"]), task("T0-004", ["T0-003"])]
        self.assertEqual(next_task.pick(tasks, "0")["id"], "T0-002")
        self.assertEqual(next_task.pick([task("T0-009"), task("T0-005")], "0")["id"], "T0-005")

    def test_finished_dependencies_do_not_push_a_ready_task_back(self):
        # T0-002 waits on finished work and unblocks a chain of two; T0-003 has no dependencies and unblocks one.
        tasks = [task("T0-001", status="done"), task("T0-002", ["T0-001"]), task("T0-003"),
                 task("T0-004", ["T0-002"]), task("T0-005", ["T0-004"]), task("T0-006", ["T0-003"])]
        self.assertEqual(next_task.pick(tasks, "0")["id"], "T0-002")

    def test_equal_critical_paths_go_to_the_task_more_tasks_wait_on(self):
        # Both unblock a chain of two; T0-002 also unblocks a third task, so it waits on fewer.
        tasks = [task("T0-001"), task("T0-002"), task("T0-003", ["T0-001"]), task("T0-004", ["T0-003"]),
                 task("T0-005", ["T0-002"]), task("T0-006", ["T0-005"]), task("T0-007", ["T0-002"])]
        self.assertEqual(next_task.pick(tasks, "0")["id"], "T0-002")

    def test_retired_tasks_waiting_on_a_task_do_not_count(self):
        tasks = [task("T0-001"), task("T0-002"), task("T0-003", ["T0-001"], status="retired"),
                 task("T0-004", ["T0-003"], status="retired"), task("T0-005", ["T0-002"])]
        self.assertEqual(next_task.pick(tasks, "0")["id"], "T0-002")

    def test_pick_is_deterministic_under_reordering(self):
        tasks = [task("T0-001"), task("T0-002"), task("T0-003", ["T0-002"])]
        self.assertEqual(next_task.pick(tasks, "0")["id"], next_task.pick(list(reversed(tasks)), "0")["id"])


class Status(unittest.TestCase):
    def test_work_in_progress_is_listed_by_id_grouped_by_status(self):
        tasks = [task("T0-001", status="in_review"), task("T0-002", status="claimed"), task("T0-003", status="in_review"), task("T0-004")]
        line = next(l for l in render.render_status(tasks, "0").splitlines() if l.startswith("- **In progress:**"))
        self.assertEqual(line, "- **In progress:** claimed T0-002; in review T0-001, T0-003. Titles are in [TASKS.md](../product/TASKS.md).")

    def test_no_work_in_progress_says_none(self):
        line = next(l for l in render.render_status([task("T0-001")], "0").splitlines() if l.startswith("- **In progress:**"))
        self.assertEqual(line, "- **In progress:** none.")


class RealRepository(unittest.TestCase):
    def test_backlog_is_valid_and_generated_files_are_fresh(self):
        self.assertEqual(check.main(str(ROOT)), 0)

    def test_an_orphan_in_a_later_planned_stage_fails_the_current_stage_run(self):
        tasks = load.load(ROOT)
        self.assertEqual(check.stage_errors(tasks, "0", ROOT), [])
        stray_a = {**task("TA-990", stage="A"), "depends": ["T0-010"]}
        errs = check.stage_errors(tasks + [stray_a], "0", ROOT)
        self.assertEqual(len(errs), 1)
        self.assertRegex(errs[0], r"^stage A has 2 tasks nothing depends on \(.*TA-990.*\)")
        stray_b = {**task("TB-990", stage="B"), "depends": ["T0-010"]}
        self.assertEqual(check.stage_errors(tasks + [stray_b], "0", ROOT), [])

    def test_commit_hook_ids_equal_the_backlog_ids(self):
        self.assertEqual(load.plain_task_ids(ROOT), load.task_ids(ROOT))

    def test_next_prints_non_ascii_titles_on_a_legacy_console(self):
        import os, subprocess
        env = {**os.environ, "PYTHONIOENCODING": "cp1252"}
        r = subprocess.run([sys.executable, "-I", str(HERE / "next.py")], cwd=ROOT, env=env, capture_output=True)
        self.assertNotIn(b"UnicodeEncodeError", r.stderr)
        self.assertIn(r.returncode, (0, 1))

    def test_render_builds_both_views_from_the_backlog(self):
        tmp = pathlib.Path(tempfile.mkdtemp())
        try:
            (tmp / "docs").mkdir()
            shutil.copytree(ROOT / load.BACKLOG, tmp / load.BACKLOG)
            shutil.copy2(ROOT / "docs/STAGES.md", tmp / "docs/STAGES.md")
            for rel in (render.INDEX, render.STATUS):
                (tmp / rel).parent.mkdir(parents=True, exist_ok=True)
                (tmp / rel).write_text("edited by hand\n", encoding="utf-8", newline="\n")
            self.assertEqual(render.main([], tmp), 0)
            for rel, text in render.outputs(tmp, load.load(tmp)).items():
                self.assertEqual((tmp / rel).read_text(encoding="utf-8"), text, rel)
        finally:
            shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    unittest.main()
