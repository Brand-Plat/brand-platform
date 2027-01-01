#!/usr/bin/env node
// Runs a judge's own small experiment without letting it change anything (FD-022). The test auditor and the reviewer may
// run `pnpm run <script>` and nothing of their own, so a Claude judge could only read code where Codex, in its read-only
// sandbox, could try it. `pnpm run factory:try` runs the JavaScript on its standard input from the root of this checkout.
// The code imports a file of the repository with `await import()` and prints what it finds; with `plant(file, from, to)`
// before that, only this run sees the file with a fault in it.
// Node's permission model is the lock: reading this checkout is allowed, and writing, reading anything else, the network,
// starting a program, worker threads and native addons are refused (https://nodejs.org/api/permissions.html). It leaves
// signals to other processes open, so this file takes those away. So the code cannot run Vitest or `node --test`;
// `pnpm test` does that.
import { spawn } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = realpathSync.native(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'));
const LIMIT_MS = 60_000;

const planted = new Map(); // by URL: the file, its text with the faults in it, and whether an import read that (FD-022)

/**
 * Makes the first import of a file see `to` where it says `from`. A text that is not there exactly once is refused, and
 * so is a fault that no import read: it would look like one that changes nothing (FD-022).
 */
function plant(file, from, to) {
  const url = pathToFileURL(path.resolve(ROOT, file)).href;
  const text = planted.get(url)?.text ?? readFileSync(fileURLToPath(url), 'utf8');
  const count = text.split(from).length - 1;
  if (count !== 1) throw new Error(`plant: the text is in ${file} ${count} times, and has to be there once`);
  planted.set(url, { file, text: text.replace(from, () => to), read: false });
}

/** Sets up the locked Node before the code runs in it: `plant`, and no signals to other processes (FD-022). */
function setUp() {
  globalThis.plant = plant;
  process.kill = process._kill = () => {
    throw Object.assign(new Error('factory:try sends no signals'), { code: 'ERR_ACCESS_DENIED' });
  };
  registerHooks({
    load(url, context, next) {
      const loaded = next(url, context);
      const fault = planted.get(url);
      if (!fault) return loaded;
      fault.read = true;
      return { ...loaded, source: fault.text };
    },
  });
  process.on('exit', () => {
    for (const { file } of [...planted.values()].filter((fault) => !fault.read)) {
      console.error(`plant: nothing imported ${file} after the fault was planted, so this run says nothing about it`);
      process.exitCode = 1;
    }
  });
}

/** Runs the code on `input` in a locked Node and answers with its exit code (FD-022). */
export function tryCode(input, { limitMs = LIMIT_MS, stdio = ['pipe', 'inherit', 'inherit'] } = {}) {
  const { NODE_OPTIONS: _options, ...env } = process.env;
  const args = ['--permission', `--allow-fs-read=${ROOT}`, `--import=${import.meta.url}`, '--input-type=module', '-'];
  const child = spawn(process.execPath, args, { cwd: ROOT, env, stdio, windowsHide: true });
  let stopped;
  setTimeout(() => {
    stopped = `stopped after ${limitMs / 1000} seconds`;
    child.kill('SIGKILL');
  }, limitMs).unref();
  input.pipe(child.stdin);
  child.stdin.on('error', () => {});
  const out = { stdout: '', stderr: '' };
  for (const name of ['stdout', 'stderr']) child[name]?.on('data', (text) => (out[name] += text));
  return new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', (code, signal) => {
      if (signal) stopped ??= `ended by ${signal}`;
      resolve({ code: code ?? 1, ...out, ...(stopped ? { stopped } : {}) });
    });
  });
}

if (process.permission) setUp();
else if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const { code, stopped } = await tryCode(process.stdin);
  if (stopped) console.error(`factory:try: ${stopped}`);
  process.exitCode = code;
}
