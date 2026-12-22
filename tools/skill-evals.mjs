#!/usr/bin/env node
// Which skill trigger cases a change must be evaluated on, and whether the committed record covers it (factory/DECISIONS.md FD-008).
//   node tools/skill-evals.mjs --since REF    fail when the change needs a trigger eval that tests/skill-triggers/results.json lacks
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const RECORD = 'tests/skill-triggers/results.json';
export const CASES = 'tests/skill-triggers/cases.json';
export const REPEAT = 3;
const SKILLS = '.claude/skills';

const sha = (text) => createHash('sha256').update(text.replace(/\r\n/g, '\n')).digest('hex');

/** The `description:` of a skill's front matter: the only text that decides which skill a prompt picks. */
export const descriptionOf = (text) => /^description:[ \t]*(.*)$/m.exec(text)?.[1].trim() ?? '';

/** One hash over every skill's name and description, since a changed description can take a case from another skill. */
export const descriptionsHash = (skills) =>
  sha([...skills].sort(([a], [b]) => (a < b ? -1 : 1)).map(([name, text]) => `${name}\t${descriptionOf(text)}`).join('\n'));

export const caseHash = (c) => sha(JSON.stringify({ prompt: c.prompt, expect: c.expect }));

/** A case passes when most of its repeated runs picked a skill it accepts. */
export const passes = (r) => Boolean(r) && r.passes * 2 > r.runs;

/**
 * What one `claude -p --output-format stream-json` event says about a trigger run: the skill it loaded, that it ended
 * without one, that it failed to run (an error, a usage limit, an overloaded API), or nothing yet (null).
 */
export function judge(event) {
  if (event.type === 'assistant') {
    const call = (event.message?.content ?? []).find((b) => b.type === 'tool_use' && b.name === 'Skill');
    return call ? { invoked: String(call.input?.skill ?? '').replace(/^.*:/, ''), note: 'skill' } : null;
  }
  if (event.type !== 'result') return null;
  const outage = /^API Error|usage limit|rate limit|overloaded/i.test(String(event.result ?? ''));
  if (outage || (event.is_error && event.subtype !== 'error_max_turns')) return { invoked: null, note: 'error' };
  return { invoked: 'none', note: 'result' };
}

/** A case's runs as the record keeps them: only runs that ran count, and errors, timeouts and crashes are counted apart. */
export function tally(runs, expect) {
  const real = runs.filter((r) => r.note === 'skill' || r.note === 'result');
  return { runs: real.length, passes: real.filter((r) => expect.includes(r.invoked)).length, errors: runs.length - real.length, got: [...new Set(real.map((r) => r.invoked))] };
}

/** The files of one version of the repository: the working tree (ref null) or a commit. */
export function tree(root, ref) {
  if (!ref) {
    const read = (rel) => (existsSync(path.join(root, rel)) ? readFileSync(path.join(root, rel), 'utf8') : null);
    const dir = path.join(root, SKILLS);
    const names = existsSync(dir) ? readdirSync(dir).filter((n) => existsSync(path.join(dir, n, 'SKILL.md'))) : [];
    return { read, names };
  }
  const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 });
  const read = (rel) => {
    try {
      return git('show', `${ref}:${rel}`);
    } catch {
      return null;
    }
  };
  const names = git('ls-tree', '--name-only', '-r', ref, '--', SKILLS)
    .split('\n')
    .map((p) => /^\.claude\/skills\/([^/]+)\/SKILL\.md$/.exec(p)?.[1])
    .filter(Boolean);
  return { read, names };
}

const skillsOf = (t) => new Map(t.names.map((n) => [n, t.read(`${SKILLS}/${n}/SKILL.md`)]));
const casesOf = (t) => JSON.parse(t.read(CASES) ?? '{"cases":[]}').cases;
const recordOf = (t) => JSON.parse(t.read(RECORD) ?? 'null');

/** What the change from `before` to `after` must be evaluated on: every case when a description changed, else the changed cases. */
export function evalsNeeded(before, after) {
  const descriptions = descriptionsHash(skillsOf(after));
  const cases = casesOf(after);
  if (descriptionsHash(skillsOf(before)) !== descriptions) return { all: true, descriptions, cases };
  const old = new Map(casesOf(before).map((c) => [c.id, caseHash(c)]));
  return { all: false, descriptions, cases: cases.filter((c) => old.get(c.id) !== caseHash(c)) };
}

/** What the record lacks for the change; each line says how to fix it. */
export function checkEvals(before, after) {
  const need = evalsNeeded(before, after);
  if (!need.cases.length) return [];
  const record = recordOf(after);
  const run = `run node tools/run-skill-triggers.mjs --record --for-change <base>, commit ${RECORD}`;
  if (!record) return [`${RECORD} is missing; ${run} (FD-008)`];
  const problems = [];
  if (need.all && record.descriptions !== need.descriptions) problems.push(`a skill description changed, so every trigger case must run again; ${run} (FD-008)`);
  const failedBefore = new Set(Object.entries(recordOf(before)?.cases ?? {}).filter(([, r]) => !passes(r)).map(([id]) => id));
  for (const c of need.cases) {
    const r = record.cases?.[c.id];
    if (!r || r.hash !== caseHash(c) || r.runs < REPEAT) problems.push(`${c.id}: no record of ${REPEAT} runs of this case as it is now; ${run} (FD-008)`);
    else if (!passes(r) && !failedBefore.has(c.id))
      problems.push(`${c.id}: picked ${r.got.join(', ')} instead of ${c.expect.join(' or ')} in ${r.runs - r.passes} of ${r.runs} runs; reword the descriptions so the prompt reaches its skill, never edit the case to match (FD-008)`);
  }
  return problems;
}

function main(argv) {
  const at = argv.indexOf('--since');
  const ref = at === -1 ? null : argv[at + 1];
  if (!ref) {
    console.error('usage: node tools/skill-evals.mjs --since REF');
    return 2;
  }
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  let base;
  try {
    base = execFileSync('git', ['merge-base', ref, 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  } catch {
    console.error(`--since ${ref}: no such commit; fetch it first (FD-008)`);
    return 2;
  }
  const problems = checkEvals(tree(root, base), tree(root, null));
  for (const p of problems) console.error(p);
  console.log(problems.length ? `skill evals: ${problems.length} problem(s)` : 'skill evals OK');
  return problems.length ? 1 : 0;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) process.exit(main(process.argv.slice(2)));
