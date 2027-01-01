#!/usr/bin/env node
// Prototype of spike S-005 (spikes/s-005/REPORT.md); T0-023 writes the real tool. Checks the dbmate markers of each
// migration, then runs Squawk on each up section (docs/architecture/MIGRATIONS.md).
// Usage: node tools/lint-migrations.mjs <file>...   Exit code: 0 when every file is clean, otherwise 1.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import squawkCli from 'squawk-cli/js/index.js';

const CONFIG = fileURLToPath(new URL('../spikes/s-005/squawk.toml', import.meta.url));
// What dbmate 2.39.0 takes for a marker: https://github.com/amacneil/dbmate/blob/main/pkg/dbmate/migration.go
const MARKER = /^--\s*migrate:(up|down)(?:\s+(.*))?$/;
// dbmate also obeys an option inside the comment after a marker, and ignores one it does not know
// (spikes/s-005/REPORT.md), so S-005 lets nothing else pass.
const MARKER_TEXT = /^(?:transaction:(true|false)(?:\s+|$))?(?:--(?!.*transaction:).*)?$/;
const COMMENT_OR_BLANK = /^\s*(?:--.*)?$/;
const CONCURRENT = 'ban-concurrent-index-creation-in-transaction';
const TIMEOUT_RULES = 'require-lock-timeout,require-statement-timeout';

const problem = (index, message) => ({ line: index + 1, rule: 'marker', message });

function readSections(lines) {
  const sections = [];
  const problems = [];
  let place = 'before';
  let reported = false;
  const closeUp = () => {
    if (place === 'up') problems.push(problem(sections.at(-1).marker, 'this up marker has no down marker'));
  };
  for (const [index, line] of lines.entries()) {
    const marker = MARKER.exec(line);
    if (!marker) {
      if (place === 'up') sections.at(-1).end = index;
      else if (!reported && !COMMENT_OR_BLANK.test(line)) {
        reported = true;
        problems.push(problem(index, place === 'down' ? 'the down section must be empty' : 'a statement stands before the first up marker'));
      }
      continue;
    }
    reported = false;
    const option = MARKER_TEXT.exec((marker[2] ?? '').trim());
    if (!option) problems.push(problem(index, 'the only text allowed after a marker is `transaction:true` or `transaction:false`, then a comment'));
    if (marker[1] === 'up') {
      closeUp();
      sections.push({ marker: index, end: index, transaction: option?.[1] !== 'false' });
      place = 'up';
    } else if (place === 'up') place = 'down';
    else problems.push(problem(index, place === 'down' ? 'this down marker has no up marker of its own' : 'this down marker stands before the first up marker'));
  }
  closeUp();
  return sections.length > 0 ? { sections, problems } : { sections, problems: [problem(0, 'there is no up marker')] };
}

/** Throws when Squawk gives no answer, so a broken Squawk never looks like a clean file (S-005). */
export function readAnswer(name, run) {
  let findings = null;
  try {
    findings = JSON.parse(run.stdout);
  } catch {
    // no answer: reported below (S-005)
  }
  if (!findings || (run.status !== 0 && findings.length === 0)) {
    throw new Error(`Squawk did not run on ${name}: ${run.error?.message ?? run.stderr}`);
  }
  return findings;
}

function runSquawk(squawk, name, sql, extra) {
  const args = ['--config', CONFIG, '--reporter', 'json', '--stdin-filepath', name, ...extra];
  return readAnswer(name, spawnSync(squawk, args, { input: sql, encoding: 'utf8' }));
}

function lintSection(squawk, name, lines, { marker, end, transaction }) {
  const own = lines.map((line, index) => (index > marker && index <= end ? line : ''));
  // Squawk skips a concurrent statement that is alone in its file, and dbmate's transaction refuses it. Under
  // transaction:false PostgreSQL takes it alone, but runs several statements sent together as one transaction. So the
  // transaction stays assumed for both, and only the first gets a second statement (S-005 AC-7).
  const sql = [...own, ...(transaction ? ['SELECT 1;'] : []), ''].join('\n');
  // a transaction:false section cannot hold the SETs; its limits come from the connection URL (S-005 AC-4)
  const extra = transaction ? [] : ['--exclude', TIMEOUT_RULES];
  const advice = transaction ? '`transaction:false` is missing from the up marker' : 'it must be the only statement of its section';
  return runSquawk(squawk, name, sql, extra).map((finding) => ({
    line: finding.line + 1,
    rule: finding.rule_name,
    message: finding.rule_name === CONCURRENT ? `${finding.message}; ${advice}` : finding.message,
  }));
}

export function lintMigration(name, text, squawk = squawkCli.getBinaryPath()) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const { sections, problems } = readSections(lines);
  return [...problems, ...sections.flatMap((section) => lintSection(squawk, name, lines, section))].sort((a, b) => a.line - b.line);
}

function main(files) {
  if (files.length === 0) throw new Error('usage: node tools/lint-migrations.mjs <file>...');
  let count = 0;
  for (const file of files) {
    for (const { line, rule, message } of lintMigration(file, readFileSync(file, 'utf8'))) {
      console.log(`${file}:${line}: ${rule}: ${message}`);
      count += 1;
    }
  }
  console.log(`lint-migrations: ${count === 0 ? 'ok' : `${count} problem(s)`}`);
  return count === 0 ? 0 : 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    console.error(`lint-migrations: ${error.message}`);
    process.exitCode = 1;
  }
}
