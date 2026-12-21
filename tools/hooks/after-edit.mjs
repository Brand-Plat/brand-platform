#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const BIOME = path.join(ROOT, 'node_modules', '@biomejs', 'biome', 'bin', 'biome');
const EXTENSIONS = /\.(m?[jt]sx?|c[jt]s|jsonc?|css)$/i;

/** The repository-relative path of the file an Edit or Write event wrote, or null for anything else. */
export function editedFile(event, root = ROOT) {
  const file = event?.tool_input?.file_path;
  if (typeof file !== 'string' || !EXTENSIONS.test(file)) return null;
  const relative = path.relative(root, path.resolve(root, file));
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) return null;
  return relative.split(path.sep).join('/');
}

/** Biome's arguments for one file: a check that reports and writes nothing. */
export function biomeArgs(file) {
  return ['check', '--no-errors-on-unmatched', file];
}

/** The hook's answer to Biome's result: silent on success, exit 2 with the report on a remaining error. */
export function afterEditOutput(file, biome) {
  if (!biome || biome.error || biome.status === 0) return { stderr: '', exitCode: 0 };
  const report = `${biome.stdout ?? ''}${biome.stderr ?? ''}`.trim().slice(-4000);
  return { stderr: `Biome reports problems in ${file}; fix them now (\`pnpm exec biome check --write ${file}\` fixes formatting and safe lint fixes):\n${report}`, exitCode: 2 };
}

export function run(stdin) {
  let event;
  try {
    event = JSON.parse(stdin || '{}');
  } catch {
    return { stderr: '', exitCode: 0 };
  }
  const file = editedFile(event);
  if (!file || !existsSync(BIOME) || !existsSync(path.join(ROOT, file))) return { stderr: '', exitCode: 0 };
  const biome = spawnSync(process.execPath, [BIOME, ...biomeArgs(file)], { cwd: ROOT, encoding: 'utf8', timeout: 30_000 });
  return afterEditOutput(file, biome);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let stdin = '';
  try {
    stdin = readFileSync(0, 'utf8');
  } catch {
  }
  const out = run(stdin);
  if (out.stderr) process.stderr.write(`${out.stderr}\n`);
  process.exitCode = out.exitCode;
}
