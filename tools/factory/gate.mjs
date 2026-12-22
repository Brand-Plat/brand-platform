#!/usr/bin/env node
// Runs gates from docs/testing/quality-gates.yaml by id, the way the factory's verify stage does, so a reviewer can
// prove a finding about a check with the one command form it may use (`pnpm run <script>`) and the right Python.
//   pnpm run gate                  list the gates this runs
//   pnpm run gate G-025 [G-062]    run them in order; the exit code is 1 if any fails
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { run, shell } from './runtime/processes.mjs';
import { resolvePython } from './runtime/python.mjs';
import { localGates, withPython } from './runtime/stages.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** The gates the ids name, or why they cannot run here. */
export function pickGates(gatesYaml, ids) {
  const gates = localGates(gatesYaml);
  const unknown = ids.filter((id) => !gates.some((g) => g.id === id));
  if (unknown.length) return { problem: `${unknown.join(', ')}: not a gate that runs on a checkout; 'pnpm run gate' lists them` };
  return { gates: ids.map((id) => gates.find((g) => g.id === id)) };
}

async function main(ids) {
  const catalogue = readFileSync(path.join(ROOT, 'docs/testing/quality-gates.yaml'), 'utf8');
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
