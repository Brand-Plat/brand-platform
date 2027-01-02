#!/usr/bin/env node
// Runs gates from docs/testing/gates/ by id, the way the factory's verify stage does, so a reviewer can
// prove a finding about a check with the one command form it may use (`pnpm run <script>`) and the right Python.
//   pnpm run gate                  list the gates this runs
//   pnpm run gate G-025 [G-062]    run them in order; the exit code is 1 if any fails
//   node tools/factory/gate.mjs --job <job>    what CI runs in that job from the catalogue: its gates with
//                                  `ci_step: catalogue`, so a new gate needs no edit of ci.yml (factory/DECISIONS.md, FD-024)
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readGates } from '../catalogue.mjs';
import { run, shell } from './runtime/processes.mjs';
import { resolvePython } from './runtime/python.mjs';
import { localGates, withPython } from './runtime/stages.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** The gates the ids name, or why they cannot run here. */
export function pickGates(catalogue, ids) {
  const gates = localGates(catalogue);
  const unknown = ids.filter((id) => !gates.some((g) => g.id === id));
  if (unknown.length) return { problem: `${unknown.join(', ')}: not a gate that runs on a checkout; 'pnpm run gate' lists them` };
  return { gates: ids.map((id) => gates.find((g) => g.id === id)) };
}

/** The ids of the gates CI takes from the catalogue in `job`. None is a mistake: a step that runs nothing proves nothing (FD-024). */
export function gatesOfJob(catalogue, job) {
  const ids = catalogue.gates.filter((g) => g.ci_step === 'catalogue' && g.ci_job === job && g.status === 'exists').map((g) => g.id);
  if (!ids.length) throw new Error(`no gate in docs/testing/gates/ has ci_step: catalogue and ci_job: ${job}`);
  return ids;
}

async function main(args) {
  const catalogue = readGates(ROOT);
  const ids = args[0] === '--job' ? gatesOfJob(catalogue, args[1]) : args;
  if (!ids.length) {
    for (const g of localGates(catalogue)) console.log(`${g.id}  ${g.command}`);
    return 0;
  }
  const { gates, problem } = pickGates(catalogue, ids);
  if (problem) {
    console.error(problem);
    return 2;
  }
  const common = (await run('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: ROOT })).stdout.trim();
  const python = gates.some((g) => g.command.startsWith('python3 ')) ? await resolvePython(run, [ROOT, ...(common ? [path.dirname(common)] : [])]) : undefined;
  let failed = 0;
  for (const g of gates) {
    const out = await shell(withPython(g.command, python), { cwd: ROOT });
    console.log(`${out.stdout}${out.stderr}`.trimEnd());
    console.log(`${g.id} (${g.command}) exited ${out.code}`);
    if (out.code !== 0 && g.fix) console.log(`fix: ${g.fix}`);
    if (out.code !== 0) failed += 1;
  }
  return failed ? 1 : 0;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (e) => {
      console.error(`gate: ${e.message}`);
      process.exit(1);
    },
  );
}
