#!/usr/bin/env node
// Runs a judge's own small experiment without letting it change anything (FD-022). The test auditor and the reviewer may
// run `pnpm run <script>` and nothing of their own, so a Claude judge could only read code where Codex, in its read-only
// sandbox, could try it. `pnpm run factory:try` runs the JavaScript on its standard input from the root of this checkout.
// The code imports a file of the repository with `await import()` and prints what it finds; with `plant(file, from, to)`
// before that, only this run sees the file with a fault in it.
// Node's permission model is the lock: reading this checkout is allowed, and writing, reading anything else, the network,
// starting a program, worker threads and native addons are refused (https://nodejs.org/api/permissions.html). So it
// cannot run Vitest or `node --test`; `pnpm test` does that.
import { spawn } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = realpathSync.native(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'));
const LIMIT_MS = 60_000;

/**
 * Makes every later import of a file see `to` where it says `from`. A text that is not there exactly once is refused: a
 * fault that was never planted would look like one that changes nothing (FD-022).
 */
function plant(file, from, to) {
  const planted = path.resolve(ROOT, file);
  const count = readFileSync(planted, 'utf8').split(from).length - 1;
  if (count !== 1) throw new Error(`plant: the text is in ${file} ${count} times, and has to be there once`);
  const url = pathToFileURL(planted).href;
  registerHooks({
    load(wanted, context, next) {
      const loaded = next(wanted, context);
      return wanted === url ? { ...loaded, source: String(loaded.source).replace(from, () => to) } : loaded;
    },
  });
}

/** Runs the code on `input` in a locked Node and answers with its exit code (FD-022). */
export function tryCode(input, { limitMs = LIMIT_MS, stdio = ['pipe', 'inherit', 'inherit'] } = {}) {
  const { NODE_OPTIONS: _options, ...env } = process.env;
  const args = ['--permission', `--allow-fs-read=${ROOT}`, `--import=${import.meta.url}`, '--input-type=module', '-'];
  const child = spawn(process.execPath, args, { cwd: ROOT, env, stdio, windowsHide: true, timeout: limitMs, killSignal: 'SIGKILL' });
  input.pipe(child.stdin);
  child.stdin.on('error', () => {});
  const out = { stdout: '', stderr: '' };
  for (const name of ['stdout', 'stderr']) child[name]?.on('data', (text) => (out[name] += text));
  return new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', (code) => resolve({ code: code ?? 1, ...out, ...(code === null ? { stopped: `stopped after ${limitMs / 1000} seconds` } : {}) }));
  });
}

if (process.permission) globalThis.plant = plant;
else if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const { code, stopped } = await tryCode(process.stdin);
  if (stopped) console.error(`factory:try: ${stopped}`);
  process.exitCode = code;
}
