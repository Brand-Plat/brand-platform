"""Tests for tools/check_gates.py. Run: python3 -I tools/test_check_gates.py"""
import copy
import importlib.util
import tempfile
import unittest
from pathlib import Path

import yaml

SPEC = importlib.util.spec_from_file_location("check_gates", Path(__file__).resolve().parent / "check_gates.py")
cg = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(cg)

TASKS = {i: f'{{id: {i}, kind: task, stage: "0", title: x, status: planned, depends: []}}\n' for i in ("T0-010", "T0-012")}
INFRA = "# Test infrastructure\n\n## 1. Command contracts\n| Command | Purpose |\n|---|---|\n| `pnpm test:arch` | Module rules |\n\n## 2. Next\n"
GATE = {
    "id": "G-001", "gate": "Format", "tool": "Biome", "command": "pnpm exec biome ci", "when": ["pr"], "blocking": "yes",
    "owner": "T0-010", "status": "planned", "proof": "fixture fails", "source": "docs/adr/0035.md", "fix": "Fix the code the message names.",
}
ARCH = {**GATE, "id": "G-002", "gate": "Boundaries", "tool": "dependency-cruiser", "command": "pnpm test:arch", "owner": "T0-012"}


class CheckGates(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        (self.root / "docs/product/tasks").mkdir(parents=True)
        for tid, text in TASKS.items():
            (self.root / f"docs/product/tasks/{tid}.yaml").write_text(text, encoding="utf-8")
        (self.root / "docs/testing").mkdir(parents=True)
        (self.root / "docs/testing/TEST_INFRASTRUCTURE.md").write_text(INFRA, encoding="utf-8")
        (self.root / "tools").mkdir()
        (self.root / "tools/real.py").write_text("print()\n", encoding="utf-8")
        (self.root / "docs/adr").mkdir()
        (self.root / "docs/adr/0035.md").write_text("# ADR\n", encoding="utf-8")

    def tearDown(self):
        self.tmp.cleanup()

    def errors(self, *gates):
        return cg.check_gates([copy.deepcopy(g) for g in gates], self.root)

    def test_valid_catalogue_passes(self):
        self.assertEqual(self.errors(GATE, ARCH), [])

    def test_missing_and_unknown_fields(self):
        broken = {k: v for k, v in GATE.items() if k != "proof"}
        broken["surprise"] = 1
        found = self.errors(broken)
        self.assertTrue(any("missing proof" in e for e in found))
        self.assertTrue(any("unknown field surprise" in e for e in found))

    def test_an_existing_gate_says_how_to_fix_its_cause(self):
        real = {k: v for k, v in GATE.items() if k != "fix"} | {"status": "exists", "command": "python3 -I tools/real.py"}
        self.assertTrue(any("needs fix" in e for e in self.errors(real)))
        self.assertTrue(any("needs fix" in e for e in self.errors({**real, "fix": "  "})))
        self.assertEqual(self.errors({**real, "fix": "Rename the file to the rule the message names."}), [])
        self.assertEqual(self.errors({k: v for k, v in GATE.items() if k != "fix"}), [])

    def test_a_fix_never_recommends_getting_past_the_gate(self):
        real = {**GATE, "status": "exists", "command": "python3 -I tools/real.py"}
        for advice in ("Skip it with --no-verify.", "Disable the rule for this file.", "Relax the threshold.", "Add a biome-ignore."):
            found = self.errors({**real, "fix": advice})
            self.assertTrue(any("fix recommends getting past the gate" in e for e in found), advice)
        self.assertEqual(self.errors({**real, "fix": "Change the code the rule points at; never add a biome-ignore or skip the hook."}), [])

    def test_a_command_reads_the_same_in_the_windows_shell(self):
        found = self.errors({**GATE, "command": "node tools/real.mjs --since HEAD^1"})
        self.assertTrue(any("cmd.exe drops ^" in e for e in found))
        self.assertEqual(self.errors({**GATE, "command": "node tools/real.mjs --since HEAD~1"}), [])

    def test_bad_id_and_duplicate_id(self):
        self.assertTrue(any("id must look like" in e for e in self.errors({**GATE, "id": "gate-1"})))
        self.assertTrue(any("duplicate id" in e for e in self.errors(GATE, {**GATE})))

    def test_invalid_when_status_and_blocking(self):
        self.assertTrue(any("when must be" in e for e in self.errors({**GATE, "when": ["sometimes"]})))
        self.assertTrue(any("when must be" in e for e in self.errors({**GATE, "when": []})))
        self.assertTrue(any("status must be" in e for e in self.errors({**GATE, "status": "done"})))
        self.assertTrue(any("blocking must be" in e for e in self.errors({**GATE, "blocking": True})))

    def test_advisory_gate_needs_a_note(self):
        self.assertTrue(any("needs a note" in e for e in self.errors({**GATE, "blocking": "no"})))
        self.assertEqual(self.errors({**GATE, "blocking": "no", "note": "baseline first"}), [])

    def test_owner_must_be_a_task_that_exists(self):
        self.assertTrue(any("not a task id" in e for e in self.errors({**GATE, "owner": "Alice"})))
        self.assertTrue(any("not a task in docs/product/tasks/" in e for e in self.errors({**GATE, "owner": "T0-999"})))

    def test_a_factory_gate_may_be_owned_by_a_decision_that_exists(self):
        (self.root / "factory").mkdir(exist_ok=True)
        (self.root / "factory/decisions").mkdir(parents=True, exist_ok=True)
        (self.root / "factory/decisions/FD-004.md").write_text("# FD-004: Checks, not prose\n", encoding="utf-8")
        self.assertFalse(any("owner" in e for e in self.errors({**GATE, "owner": "FD-004"})))
        self.assertTrue(any("not a decision in factory/decisions/" in e for e in self.errors({**GATE, "owner": "FD-009"})))

    def test_existing_gate_must_name_a_real_file(self):
        good = {**GATE, "status": "exists", "command": "python3 -I tools/real.py"}
        self.assertEqual(self.errors(good), [])
        self.assertTrue(any("tools/missing.py does not exist" in e for e in self.errors({**good, "command": "python3 -I tools/missing.py"})))
        self.assertTrue(any("names no file" in e for e in self.errors({**good, "command": "echo ok"})))
        self.assertEqual(self.errors({**good, "command": "pnpm test"}), ["G-001: pnpm test needs a root package.json"])

    def test_existing_pnpm_gate_must_resolve_in_the_root_package_json(self):
        (self.root / "package.json").write_text(
            '{"scripts": {"lint": "biome ci", "knip": "knip"}, "devDependencies": {"@biomejs/biome": "2.6.10"}}', encoding="utf-8")
        exists = {**GATE, "status": "exists"}
        self.assertEqual(self.errors({**exists, "command": "pnpm exec biome ci"}), [])
        self.assertEqual(self.errors({**exists, "command": "pnpm lint && pnpm knip"}), [])
        self.assertEqual(self.errors({**exists, "command": "pnpm lint && pnpm db:lint"}),
                         ["G-001: pnpm db:lint: the root package.json has no script db:lint"])

    def test_pnpm_exec_resolves_a_command_that_a_dependency_declares(self):
        (self.root / "package.json").write_text(
            '{"devDependencies": {"@typescript/native": "npm:typescript@7.0.2", "@biomejs/biome": "2.6.10"}}', encoding="utf-8")
        exists = {**GATE, "status": "exists"}
        tsc, spectral = {**exists, "command": "pnpm exec tsc -p ."}, {**exists, "command": "pnpm exec spectral lint"}
        cg.DEFERRED.clear()
        self.assertEqual(self.errors(tsc), [])
        self.assertEqual(cg.DEFERRED, ["pnpm exec tsc"])
        self.assertEqual(cg.check_gates([tsc], self.root, require_installed=True),
                         ["G-001: pnpm exec tsc: node_modules is missing, so tsc cannot be resolved; run pnpm install first"])
        native = self.root / "node_modules/@typescript/native"
        native.mkdir(parents=True)
        (native / "package.json").write_text('{"name": "typescript", "bin": {"tsc": "bin/tsc"}}', encoding="utf-8")
        (self.root / "node_modules/@biomejs/biome").mkdir(parents=True)
        (self.root / "node_modules/@biomejs/biome/package.json").write_text('{"name": "@biomejs/biome", "bin": "bin/biome"}', encoding="utf-8")
        for require in (False, True):
            self.assertEqual(cg.check_gates([tsc], self.root, require_installed=require), [])
            self.assertEqual(cg.check_gates([spectral], self.root, require_installed=require),
                             ["G-001: pnpm exec spectral: spectral is neither a root dependency nor a command one of them declares"])

    def test_source_must_be_an_existing_file_with_forward_slashes(self):
        self.assertEqual(self.errors(GATE), [])
        for source in ("docs/adr\\0035.md", "docs/adr/0099.md"):
            self.assertEqual(self.errors({**GATE, "source": source}),
                             [f"G-001: source {source} is not a repository file path with forward slashes"])

    def test_replaced_by_must_name_a_gate(self):
        self.assertEqual(self.errors({**GATE, "replacedBy": "G-002"}, ARCH), [])
        self.assertTrue(any("replacedBy G-777" in e for e in self.errors({**GATE, "replacedBy": "G-777"})))

    def test_every_infrastructure_command_must_be_catalogued(self):
        self.assertEqual(cg.check_infra([copy.deepcopy(ARCH)], self.root), [])
        missing = cg.check_infra([copy.deepcopy(GATE)], self.root)
        self.assertEqual(missing, [f"{cg.INFRA}: command `pnpm test:arch` is not in the gate catalogue"])

    def test_render_is_stable_and_escapes_pipes(self):
        gate = {**GATE, "gate": "A | B"}
        text = cg.render([gate])
        self.assertIn("A \\| B", text)
        self.assertEqual(text, cg.render([gate]))
        self.assertIn("1 gates; 1 block; 0 exist today and 1 are planned.", text)

    def ci(self, *gates):
        (self.root / ".github/workflows").mkdir(parents=True, exist_ok=True)
        (self.root / ".github/workflows/ci.yml").write_text(
            "jobs:\n  docs:\n    steps:\n      - run: python3 -I tools/real.py\n"
            "  orphan:\n    steps:\n      - run: python3 -I tools/real.py\n"
            "  gates:\n    needs: [docs]\n    steps:\n      - run: echo\n", encoding="utf-8")
        return cg.check_ci([copy.deepcopy(g) for g in gates], self.root)

    def test_existing_pull_request_gate_must_run_in_a_required_job(self):
        real = {**GATE, "status": "exists", "command": "python3 -I tools/real.py"}
        self.assertEqual(self.ci({**real, "ci_job": "docs"}), [])
        self.assertEqual(self.ci(real), ["G-001: exists and runs on pull requests, so it needs ci_job (a job in .github/workflows/ci.yml)"])
        self.assertEqual(self.ci({**real, "ci_job": "nope"}), ["G-001: ci_job nope is not a job in .github/workflows/ci.yml"])
        self.assertEqual(self.ci({**real, "ci_job": "orphan"}), ["G-001: ci_job orphan is not required by the gates job"])
        self.assertEqual(self.ci({**real, "ci_job": "docs", "command": "python3 -I tools/other.py"}), ["G-001: ci_job docs does not run tools/other.py"])

    def test_existing_pnpm_gate_must_run_its_head_in_the_job(self):
        (self.root / ".github/workflows").mkdir(parents=True, exist_ok=True)
        (self.root / ".github/workflows/ci.yml").write_text(
            "jobs:\n  ws:\n    steps:\n      - run: |\n          pnpm exec biome ci\n          pnpm typecheck\n"
            "  gates:\n    needs: [ws]\n    steps:\n      - run: echo\n", encoding="utf-8")
        hook = {**GATE, "status": "exists", "when": ["hook"], "ci_job": "ws"}
        self.assertEqual(cg.check_ci([{**hook, "command": "pnpm exec biome check --staged"}], self.root), [])
        self.assertEqual(cg.check_ci([{**hook, "command": "pnpm typecheck"}], self.root), [])
        self.assertEqual(cg.check_ci([{**hook, "command": "pnpm knip"}], self.root), ["G-001: ci_job ws does not run pnpm knip"])

    def test_a_head_must_be_a_whole_command_in_the_job(self):
        (self.root / ".github/workflows").mkdir(parents=True, exist_ok=True)
        (self.root / ".github/workflows/ci.yml").write_text(
            "jobs:\n  ws:\n    steps:\n      - run: pnpm lint:strict && pnpm test:arch\n"
            "      - run: echo \"pnpm knip\"; pnpm jscpd\n"
            "  gates:\n    needs: [ws]\n    steps:\n      - run: echo\n", encoding="utf-8")
        gate = {**GATE, "status": "exists", "when": ["pr"], "ci_job": "ws"}
        for head in ("pnpm lint", "pnpm test", "pnpm knip"):
            self.assertEqual(cg.check_ci([{**gate, "command": head}], self.root), [f"G-001: ci_job ws does not run {head}"])
        for head in ("pnpm lint:strict", "pnpm test:arch", "pnpm jscpd"):
            self.assertEqual(cg.check_ci([{**gate, "command": head}], self.root), [])

    def test_a_job_that_runs_pnpm_test_runs_every_test_file_but_the_stryker_proof(self):
        (self.root / ".github/workflows").mkdir(parents=True, exist_ok=True)
        gate = {**GATE, "status": "exists", "when": ["pr"], "ci_job": "ws"}

        def ci(run, command):
            (self.root / ".github/workflows/ci.yml").write_text(
                f"jobs:\n  ws:\n    steps:\n      - run: {run}\n  gates:\n    needs: [ws]\n    steps:\n      - run: echo\n", encoding="utf-8")
            return cg.check_ci([{**gate, "command": command}], self.root)

        for command in ("node --test tests/factory/a.test.mjs tests/b.test.mjs", "python3 -I tools/tasks/test_tasks.py"):
            self.assertEqual(ci("pnpm test", command), [])
        for path in ("tests/test-stack/stryker.test.mjs", "tests/sql/run.sh", "tools/factory/statechart.mjs"):
            self.assertEqual(ci("pnpm test", f"node {path}"), [f"G-001: ci_job ws does not run {path}"])
        # FD-018: pnpm test holds the coverage floors; a filtered run does not
        self.assertEqual(ci("pnpm test", "pnpm test:coverage"), [])
        self.assertEqual(ci("pnpm test -- money", "pnpm test:coverage"), ["G-001: ci_job ws does not run pnpm test:coverage"])
        for run in ("pnpm test:coverage", "pnpm test -- money"):
            self.assertEqual(ci(run, "node --test tests/b.test.mjs"), ["G-001: ci_job ws does not run tests/b.test.mjs"])

    def test_a_gate_from_the_catalogue_needs_only_the_step_that_runs_them_all(self):
        (self.root / ".github/workflows").mkdir(parents=True, exist_ok=True)
        gate = {**GATE, "status": "exists", "when": ["pr"], "ci_job": "ws", "ci_step": "catalogue", "command": "python3 -I tools/real.py"}

        def ci(run, **change):
            (self.root / ".github/workflows/ci.yml").write_text(
                yaml.safe_dump({"jobs": {"ws": {"steps": [{"run": run}]}, "gates": {"needs": ["ws"], "steps": [{"run": "echo"}]}}}), encoding="utf-8")
            return cg.check_ci([{**gate, **change}], self.root)

        step = "node tools/factory/gate.mjs --job ws"
        missing = [f"G-001: ci_job ws does not run `{step}` as a line of its own"]
        self.assertEqual(ci(step), [])
        self.assertEqual(ci(f"pnpm install\n{step}"), [])
        for run in ("python3 -I tools/real.py", "node tools/factory/gate.mjs --job other", f"{step} || true", f"echo {step}", f"# {step}", f"{step}-2"):
            self.assertEqual(ci(run), missing, run)
        self.assertEqual(ci(step, ci_step="yes"), ["G-001: ci_step is 'catalogue' or left out"])
        self.assertEqual(ci(step, when=["merge"]), ["G-001: ci_step: catalogue is for a gate whose when includes pr"])

    def test_planned_gate_names_no_job_and_only_advisory_hook_gates_need_none(self):
        self.assertEqual(self.ci({**GATE, "ci_job": "docs"}), ["G-001: a planned gate does not run in CI yet, so it names no ci_job"])
        hook = {**GATE, "status": "exists", "when": ["hook"], "command": "python3 -I tools/real.py"}
        self.assertEqual(self.ci({**hook, "blocking": "no"}), [])
        self.assertEqual(self.ci({**hook, "blocking": "yes"}), ["G-001: exists and runs on pull requests, so it needs ci_job (a job in .github/workflows/ci.yml)"])
        self.assertEqual(self.ci({**hook, "blocking": "yes", "ci_job": "docs"}), [])

    def test_the_real_catalogue_is_valid(self):
        gates = cg.load(cg.ROOT)
        self.assertEqual(cg.check_gates(gates, cg.ROOT), [])
        self.assertEqual(cg.check_ci(gates, cg.ROOT), [])
        self.assertEqual(cg.check_infra(gates, cg.ROOT), [])

    def test_loader_reads_one_file_per_gate_and_refuses_a_misnamed_one(self):
        folder = self.root / "docs/testing/gates"
        folder.mkdir(parents=True)
        (folder / "README.md").write_text("fields\n", encoding="utf-8")
        (folder / "G-002.yaml").write_text("id: G-002\n", encoding="utf-8")
        (folder / "G-001.yaml").write_text("id: G-001\n", encoding="utf-8")
        self.assertEqual([g["id"] for g in cg.load(self.root)], ["G-001", "G-002"])
        (folder / "G-003.yaml").write_text("id: G-004\n", encoding="utf-8")
        with self.assertRaises(SystemExit) as raised:
            cg.load(self.root)
        self.assertIn("G-003.yaml: id is 'G-004'", str(raised.exception))
        (folder / "G-003.yaml").unlink()
        (folder / "gates.yaml").write_text("gates: []\n", encoding="utf-8")
        with self.assertRaises(SystemExit) as raised:
            cg.load(self.root)
        self.assertIn("gates.yaml: not an entry file", str(raised.exception))


if __name__ == "__main__":
    unittest.main()
