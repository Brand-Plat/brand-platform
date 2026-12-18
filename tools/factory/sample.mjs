#!/usr/bin/env node
// A few pull requests merged into main lately, picked at random for the founder to read closely (T0-143).
//   pnpm factory:sample [--count N] [--days N] [--seed S] [--root DIR] [--ref REF]
// Reads the first-parent history of main: each squash merge is one commit whose subject ends in `(#<number>)`.
// Sampling is how a reviewer keeps tasting the work without reading every diff; the checklist asks what the
// environment should change so a problem found cannot come back, not how to fix that one pull request.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const CHECKLIST = [
  'Would a type, a data structure or a module boundary make the mistake impossible?',
  'Would a lint rule or a test catch it in CI? Its message should say what to do instead.',
  'Did the change copy a pattern that should not spread (a workaround, a suppression, a comment that excuses a hack)?',
  'Is there evidence the change works (a failing then passing test, a command and its output)?',
  'Only if none of the above can hold it: should a skill or a rule say it?',
];

/** A seeded pseudo-random generator (mulberry32), so `--seed` picks the same pull requests every time. */
export function random(seed) {
  let a = [...String(seed)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 2654435761) >>> 0, 1779033703);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** At most `count` of `merged`, picked at random without repeats; with no `seed`, a different pick each time. */
export function pick(merged, { count, seed = `${Date.now()}` }) {
  const next = random(seed);
  const pool = [...merged];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

/** The merged pull requests on `ref` within `days`: one first-parent commit each, newest first, with its files. */
export function mergedPullRequests(root, ref, days) {
  const log = execFileSync('git', ['log', '--first-parent', `--since=${days} days ago`, '--format=%H%x1f%s', ref], { cwd: root, encoding: 'utf8' });
  return log
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [sha, subject] = line.split('\x1f');
      const m = /^(.*) \(#(\d+)\)$/.exec(subject);
      return m && { sha, number: Number(m[2]), title: m[1] };
    })
    .filter(Boolean)
    .map((pr) => ({ ...pr, files: execFileSync('git', ['show', '--name-only', '--format=', pr.sha], { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean) }));
}

/** The report the founder reads. */
export function formatSample(sample, { days }) {
  if (sample.length === 0) return `No pull request merged into main in the last ${days} days, so there is nothing to sample.`;
  const lines = [`${sample.length} pull request${sample.length === 1 ? '' : 's'} merged in the last ${days} days, picked at random. Read each closely, then ask:`, ...CHECKLIST.map((q, i) => `  ${i + 1}. ${q}`), ''];
  for (const pr of sample) lines.push(`#${pr.number} ${pr.title}`, ...pr.files.map((f) => `  ${f}`), '');
  return lines.join('\n').trimEnd();
}

const whole = (argv, flag, fallback) => {
  const at = argv.indexOf(flag);
  if (at === -1) return fallback;
  const n = Number(argv[at + 1]);
  return Number.isInteger(n) && n > 0 ? n : undefined;
};

function main(argv) {
  const count = whole(argv, '--count', 3);
  const days = whole(argv, '--days', 7);
  if (count === undefined || days === undefined) {
    console.error('factory:sample: --count and --days take a whole number greater than 0, for example --count 3 --days 7');
    return 2;
  }
  const value = (flag) => (argv.includes(flag) ? argv[argv.indexOf(flag) + 1] : undefined);
  const root = path.resolve(value('--root') ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'));
  const merged = mergedPullRequests(root, value('--ref') ?? 'main', days);
  console.log(formatSample(pick(merged, { count, seed: value('--seed') }), { days }));
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
