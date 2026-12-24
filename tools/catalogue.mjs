// The catalogues kept one entry per file: quality gates and engineering rules (factory/decisions/FD-010.md), and the
// backlog's tasks (factory/decisions/FD-013.md). Two pull requests that each add an entry then never change the same
// file. Every reader loads them from here, sorted by id.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'yaml';

export const GATES = 'docs/testing/gates';
export const RULES = 'docs/process/rules';
export const TASKS = 'docs/product/tasks';

const ENTRY = /^[A-Z][A-Z0-9]*(?:-[A-Z]+)*-\d{3}\.yaml$/;

function collect(dir, files, read) {
  const problems = [];
  const out = [];
  for (const name of files) {
    if (name === 'README.md') continue;
    if (!ENTRY.test(name)) {
      problems.push(`${dir}/${name}: not an entry file; name it <id>.yaml`);
      continue;
    }
    let entry;
    try {
      entry = parse(read(name));
    } catch (e) {
      problems.push(`${dir}/${name}: not valid YAML: ${String(e.message).split('\n')[0]}`);
      continue;
    }
    const id = name.slice(0, -'.yaml'.length);
    if (entry?.id !== id) problems.push(`${dir}/${name}: id is ${JSON.stringify(entry?.id)}; a file is named by its entry's id`);
    else out.push(entry);
  }
  if (problems.length) throw new Error(problems.join('\n'));
  return out.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** Every entry in a catalogue folder of a checkout, sorted by id. */
export function readEntries(root, dir) {
  const full = path.join(root, dir);
  // a branch made before FD-010 (FD-013 for the backlog) still has a single file; merging main brings the folder
  const decision = dir === TASKS ? 'FD-013' : 'FD-010';
  if (!existsSync(full)) throw new Error(`${dir} is missing; a branch made before factory/decisions/${decision}.md needs origin/main merged into it`);
  return collect(dir, readdirSync(full).sort(), (name) => readFileSync(path.join(full, name), 'utf8'));
}

export const readGates = (root) => ({ gates: readEntries(root, GATES) });
export const readRules = (root) => ({ rules: readEntries(root, RULES) });


/** Every entry in a catalogue folder as a commit has it (`ref`, such as origin/main), read in one git call. */
export function readEntriesAt(cwd, ref, dir) {
  const git = (args, input) => spawnSync('git', args, { cwd, input, windowsHide: true, maxBuffer: 1 << 28 });
  const listed = git(['ls-tree', '-z', '--name-only', `${ref}:${dir}`]);
  if (listed.status !== 0 || listed.error) throw new Error(String(listed.stderr || listed.error?.message || `git exited ${listed.status}`).trim());
  const names = listed.stdout.toString('utf8').split('\0').filter(Boolean).sort();
  const wanted = names.filter((n) => n !== 'README.md');
  const batch = git(['cat-file', '--batch'], wanted.map((n) => `${ref}:${dir}/${n}`).join('\n') + '\n');
  if (batch.status !== 0 || batch.error) throw new Error(String(batch.stderr || batch.error?.message).trim());
  const blobs = new Map();
  let at = 0;
  for (const name of wanted) {
    const end = batch.stdout.indexOf(0x0a, at);
    const header = batch.stdout.subarray(at, end).toString('utf8');
    const size = Number(/ blob (\d+)$/.exec(header)?.[1]);
    if (!Number.isInteger(size)) throw new Error(`cannot read ${ref}:${dir}/${name}: ${header}`);
    blobs.set(name, batch.stdout.subarray(end + 1, end + 1 + size).toString('utf8'));
    at = end + 1 + size + 1;
  }
  return collect(dir, names, (name) => blobs.get(name));
}

/**
 * The backlog's tasks as a commit has them. A commit from before factory/decisions/FD-013.md has one
 * docs/product/tasks.yaml instead of the folder; the benchmark replays such commits, so it is read too.
 */
export function readTasksAt(cwd, ref) {
  const folder = spawnSync('git', ['cat-file', '-e', `${ref}:${TASKS}`], { cwd, windowsHide: true });
  if (folder.status === 0) return readEntriesAt(cwd, ref, TASKS);
  const single = spawnSync('git', ['show', `${ref}:docs/product/tasks.yaml`], { cwd, windowsHide: true, maxBuffer: 1 << 28 });
  if (single.status !== 0 || single.error) throw new Error(`no backlog at ${ref}: ${String(single.stderr || single.error?.message).trim()}`);
  return parse(single.stdout.toString('utf8')).tasks ?? [];
}
