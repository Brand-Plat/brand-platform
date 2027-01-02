// What a finished run teaches the factory (factory/decisions/FD-018.md): where its time and money went, what sent work
// back and what it had to ask, from the run's own record. No agent writes it. The founder's session reads it after a run
// and proposes the factory change each repeated cost asks for; the founder decides.
import { ownCosts } from './harness.mjs';

const JUDGES = ['plan-review', 'audit-tests', 'e2e', 'review'];
const minutes = (ms) => `${Math.round(ms / 60000)} min`;
const firstLine = (text) => String(text ?? '').split(/\r?\n/)[0].slice(0, 240);
const sum = (values) => values.reduce((total, value) => total + Number(value ?? 0), 0);

/** The record's steps with every agent launch once: one that waited at a gate is recorded again when the run goes on (FD-003 item 7). */
function launchesOf(steps) {
  const seen = new Set();
  return steps.filter((s) => {
    const key = s.usage && `${s.stage}|${JSON.stringify(s.usage)}`;
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** How long the run waited, by who it waited for: from each stop to the start of the step after it (FD-018 item 10). */
function waits(steps) {
  const found = { founder: 0, machine: 0 };
  for (const [i, s] of steps.entries()) {
    const next = steps[i + 1];
    if (s.step !== 'final' || !next || next.elapsedMs === undefined) continue;
    const forFounder = s.outcome === 'stopped' || /for the founder/.test(s.reason ?? '');
    found[forFounder ? 'founder' : 'machine'] += Math.max(0, Date.parse(next.at) - next.elapsedMs - Date.parse(s.at));
  }
  return found;
}

/** The figures of one run: { minutes by kind, cost, returns, questions, slowest checks }. `verify` is its verify.json. */
export function lessons(record, verify) {
  const steps = record.steps ?? [];
  const launches = launchesOf(steps);
  const costs = ownCosts(launches);
  const of = (stages) => launches.map((s, i) => ({ ...s, cost: costs[i] })).filter((s) => stages.includes(s.stage));
  const numbered = steps.filter((s) => typeof s.step === 'number');
  const waited = waits(steps);
  return {
    time: {
      'agents that build (plan, implement)': sum(of(['plan', 'implement']).map((s) => s.usage.durationMs)),
      'judges (plan review, test audit, e2e, review)': sum(steps.filter((s) => JUDGES.includes(s.stage)).map((s) => s.elapsedMs)),
      'checks on this machine (implement, verify)': sum(steps.map((s) => s.checksMs)) + sum(steps.filter((s) => s.stage === 'verify').map((s) => s.elapsedMs)),
      'publish and merge, with GitHub': sum(numbered.filter((s) => ['publish', 'merge'].includes(s.stage)).map((s) => s.elapsedMs)),
      'waiting for the founder': waited.founder,
      'waiting for a machine or provider problem': waited.machine,
    },
    cost: { build: sum(of(['plan', 'implement']).map((s) => s.cost)), judge: sum(of(JUDGES).map((s) => s.cost)) },
    returns: numbered.filter((s) => s.outcome !== 'pass').map((s) => `${s.stage} (step ${s.step})${s.byFounder ? ', asked by the founder' : ''}: ${firstLine(s.reason ?? s.verdict)}`),
    fixes: numbered.flatMap((s) => (s.innerFixes ?? []).map((why) => `step ${s.step}: ${firstLine(why)}`)),
    stops: steps.filter((s) => s.step === 'final').map((s) => `${s.stage}: ${firstLine(s.reason)}`),
    slowest: [...(verify?.results ?? [])].filter((r) => r.seconds > 0).sort((a, b) => b.seconds - a.seconds).slice(0, 5).map((r) => `${r.id} (${r.command}): ${r.seconds} s`),
  };
}

const list = (title, lines, none) => [`## ${title}`, '', ...(lines.length ? lines.map((l) => `- ${l}`) : [none]), ''];

/** retro.md for a run that ended or stopped. */
export function retrospective(record, verify) {
  const l = lessons(record, verify);
  return [
    `# Retrospective: ${record.task}, run ${record.runId}`,
    '',
    'Written by the runtime from the run record (factory/decisions/FD-018.md). Whatever is here more than once, or is large, is what to fix in the factory next: a check, an instruction or the runtime. The founder decides.',
    '',
    ...list('Where the time went', Object.entries(l.time).map(([what, ms]) => `${what}: ${minutes(ms)}`), ''),
    ...list('What the agents cost', [`building: $${l.cost.build.toFixed(2)}`, `judging, without Codex: $${l.cost.judge.toFixed(2)}`], ''),
    ...list('What sent work back', l.returns, 'Nothing.'),
    ...list('What the checks found before implement handed off', l.fixes, 'Nothing.'),
    ...list('Every stop', l.stops, 'None.'),
    ...list('The slowest checks of the last round', l.slowest, 'Not recorded.'),
  ].join('\n');
}
