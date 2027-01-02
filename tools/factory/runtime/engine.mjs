// The factory's state machine (factory/DECISIONS.md, T0-095). It walks the blueprint for one task by recorded outcomes only:
// every stage returns `pass`, `fail` or `revise`, and the edge with that `x-local.outcome` decides the next stage.
// Every return to `implement` and every plan revision counts against `loopLimit`; one more stops the run. What the
// founder asks for at a gate does not count: that is the founder steering, not the agents failing (T0-157). Nor does a
// result with `ownCap`: its stage allows only so many of them itself (plan-review, FD-024). A deterministic stage that fails the same way twice in a row also stops it: another attempt is not progress.
// A stage that could not judge or build at all (`waiting`: a provider outage, a machine problem, a question for the
// founder) pauses the run where it is; that is not a return. So does a stop that was asked for.
// Agents, the deterministic stages, the founder's gates and the run record are passed in as ports, so the same
// engine runs real harnesses and the stubs in tests/factory/.

import { MachineProblem, StopRequested, withLockHelp } from './processes.mjs';

export const OUTCOMES = ['pass', 'fail', 'revise'];
export const STOPPED = 'stopped by request';
export const INTERRUPTED = 'interrupted';

/** The blueprint's stages as {name: {worker, deterministic, gates, edges}} with edges as [{to, outcome}]. */
export function compileBlueprint(factory) {
  const stages = {};
  for (const [name, stage] of Object.entries(factory.blueprint.stages)) {
    const to = stage.to;
    const edges = typeof to === 'string' ? [{ to, outcome: 'pass' }] : to.map((e) => ({ to: e.stage, outcome: e['x-local']?.outcome }));
    const gates = Object.entries(stage.gates ?? {}).map(([gate, g]) => ({ name: gate, ...g['x-local'] }));
    stages[name] = { name, worker: stage.worker, deterministic: stage['x-local']?.deterministic === true, gates, edges };
  }
  const start = factory.blueprint.start.to;
  return { start, stages, loopLimit: factory['x-local'].loopLimit };
}

/**
 * Runs one task to `end`, or stops it.
 * @param {object} input
 * @param {ReturnType<typeof compileBlueprint>} input.blueprint
 * @param {object} input.task the task row
 * @param {{agent: Function, deterministic: Record<string, Function>, gate: Function, record: Function, stopRequested?: () => boolean, checkpoint?: Function}} input.ports
 *   `checkpoint` saves, after each stage, where the run would continue if it were killed
 * @param {{stage: string, step: number, returns: number, pending?: object}} [input.resume] where a waiting run left off;
 *   `pending` is the result of a stage that finished before its gate opened, so the stage does not run again
 * @returns {Promise<{status: 'end'|'stopped'|'waiting', stage: string, reason?: string, returns: number}>}
 */
export async function runTask({ blueprint, task, ports, resume }) {
  const ctx = { task, history: [], returns: resume?.returns ?? 0, ...(resume?.lastFailure ? { lastFailure: resume.lastFailure } : {}), ...(resume?.startSha ? { startSha: resume.startSha } : {}) };
  let stage = resume?.stage ?? blueprint.start;
  let step = resume?.step ?? 0;
  let pending = resume?.pending;
  while (stage !== 'end') {
    const def = blueprint.stages[stage];
    if (!def) return stop(ports, ctx, stage, `the blueprint has no stage '${stage}'`);
    if (ports.stopRequested?.()) return wait(ports, ctx, stage, STOPPED, step, pending, { startSha: ctx.startSha });
    step += 1;
    const started = Date.now();
    const done = await runStage(ports, def, ctx, pending);
    const elapsedMs = Date.now() - started;
    pending = undefined;
    if (done.waiting) return wait(ports, ctx, stage, done.waiting, step - 1, done.pending, { ...done, elapsedMs });
    const { result } = done;
    if (!OUTCOMES.includes(result.outcome)) return stop(ports, ctx, stage, `stage '${stage}' returned '${result.outcome}', not one of ${OUTCOMES.join(', ')}${because(result)}`);
    // how long the stage took on this machine, agents and checks together, for the run's retrospective (FD-018)
    await ports.record({ step, stage, ...result, elapsedMs });
    ctx.history.push({ stage, ...result });
    const edge = def.edges.find((e) => e.outcome === result.outcome);
    if (!edge) return stop(ports, ctx, stage, `stage '${stage}' has no edge for outcome '${result.outcome}'${because(result)}`);
    if (result.outcome !== 'pass') {
      // main moving is not the change failing again: a second conflict, even in the same file, is new work (FD-010 item 5)
      const signature = def.deterministic && !['behind', 'conflict'].includes(result.kind) ? failureSignature(stage, result) : undefined;
      if (signature && ctx.lastFailure?.signature === signature) return stop(ports, ctx, stage, `${stage} failed the same way twice in a row (${result.reason}); another attempt would not be progress`);
      result.signature = signature;
      // one answer steers once: a planner that hands the same plan back meets the same answer, and that return counts (FD-018)
      // a plan review in between does not make the same answer a new one (FD-024)
      const before = ctx.history.slice(0, -1).findLast((h) => h.outcome !== 'pass' && !h.ownCap) ?? ctx.lastFailure;
      if (!(result.byFounder || result.ownCap) || (result.byFounder && before?.byFounder && before.reason === result.reason)) ctx.returns += 1;
      ctx.lastFailure = { stage, ...result };
      if (ctx.returns > blueprint.loopLimit) return stop(ports, ctx, stage, `return ${ctx.returns} exceeds loopLimit ${blueprint.loopLimit}`);
    }
    stage = edge.to;
    if (stage !== 'end') await ports.checkpoint?.({ stage, gate: INTERRUPTED, step, returns: ctx.returns, ...(ctx.lastFailure ? { lastFailure: ctx.lastFailure } : {}) });
  }
  await ports.record({ step: step + 1, stage: 'end', outcome: 'pass', returns: ctx.returns });
  return { status: 'end', stage: 'end', returns: ctx.returns };
}

async function runStage(ports, def, ctx, pending) {
  const { name: stage } = def;
  const before = def.gates.filter((g) => g.paths === 'changed');
  const after = def.gates.filter((g) => g.paths !== 'changed');
  let result = pending;
  try {
    const founder = await openGates(ports, before, stage, ctx);
    if (founder.answer === 'waiting') return { waiting: founder.gate };
    if (founder.answer === 'revise') return { result: sentBack(founder) };
    ctx.founderApproved = founder.answer === 'approved';
    result ??= def.deterministic ? await runDeterministic(ports, stage, ctx) : await ports.agent(stage, def.worker, ctx);
    // a question the agent put to the founder outlives a stop; any other wait may only be the stop's doing (FD-001 item 5)
    if (result.outcome === 'waiting') return { waiting: ports.stopRequested?.() && !result.asked ? STOPPED : result.reason, startSha: result.startSha, usage: result.usage };
    if (result.outcome === 'pass' && after.length) {
      const gate = await openGates(ports, after, stage, ctx);
      if (gate.answer === 'waiting') return { waiting: gate.gate, pending: result, note: gate.note };
      if (gate.answer === 'revise') return { result: { ...result, ...sentBack(gate) } };
    }
    return { result };
  } catch (e) {
    if (!(e instanceof StopRequested || e instanceof MachineProblem)) throw e;
    return { waiting: e instanceof StopRequested ? STOPPED : `machine problem: ${e.message}`, pending: result, startSha: ctx.startSha };
  }
}

/** The outcome of a gate that sends the work back. One with a `kind` is the runtime's own (main moved), not the founder's (T0-157). */
const sentBack = ({ gate, note, kind }) => ({ outcome: 'revise', reason: `${gate}: ${note ?? 'the founder asked for changes'}`, ...(kind ? { kind } : { byFounder: true }) });

const because = (result) => (result.reason ? `: ${result.reason}` : '');

/**
 * What identifies a deterministic failure across attempts: the stage, its reason and its log, with what changes
 * between identical failures removed (commit SHAs, durations, dates and clock times). Paths stay: every attempt of
 * a run works in the same worktree, and the path is often what tells two failures apart. Two attempts that fail
 * the same gate on a different test differ in the log, so only a true repeat matches.
 */
export function failureSignature(stage, result) {
  const normal = (text) =>
    String(text ?? '')
      .replace(/\b[0-9a-f]{40}\b/g, '<sha>')
      .replace(/\d{4}-\d\d-\d\d[T ][\d:.]+Z?/g, '<time>')
      .replace(/\b\d{1,2}:\d\d:\d\d(\.\d+)?\b/g, '<time>')
      .replace(/duration_ms:?\s*[\d.]+/g, 'duration_ms <duration>')
      .replace(/\b\d+(\.\d+)?\s?(ms|s|m)\b/g, '<duration>')
      .replace(/\s+/g, ' ')
      .trim();
  return `${stage}:${normal(result.reason)}:${normal(result.log)}`;
}

async function runDeterministic(ports, stage, ctx) {
  const run = ports.deterministic[stage];
  if (!run) return { outcome: 'error', reason: `no runtime code for deterministic stage '${stage}'` };
  return run(ctx);
}

async function openGates(ports, gates, stage, ctx) {
  for (const gate of gates) {
    const answer = await ports.gate(stage, gate, ctx);
    if (answer.opened) return { gate: gate.name, answer: answer.answer, note: answer.note, kind: answer.kind };
  }
  return { answer: 'closed' };
}

async function stop(ports, ctx, stage, reason) {
  await ports.record({ step: 'final', stage, outcome: 'stopped', reason, returns: ctx.returns });
  return { status: 'stopped', stage, reason, returns: ctx.returns };
}

function waitReason(gate) {
  if (gate.startsWith('provider outage')) return `waiting for the provider: ${gate}`;
  if (gate.startsWith('machine problem') || gate === STOPPED) return withLockHelp(`paused: ${gate}`);
  return `waiting for the founder at ${gate}`;
}

async function wait(ports, ctx, stage, gate, step, pending, extra = {}) {
  const resume = { stage, gate, step, returns: ctx.returns, ...(pending ? { pending } : {}), ...(ctx.lastFailure ? { lastFailure: ctx.lastFailure } : {}), ...(extra.startSha ? { startSha: extra.startSha } : {}) };
  const reason = `${waitReason(String(gate))}${extra.note ? `: ${extra.note}` : ''}`;
  await ports.record({ step: 'final', stage, outcome: 'waiting', reason, resume, ...(extra.usage ? { usage: extra.usage } : {}), ...(extra.elapsedMs === undefined ? {} : { elapsedMs: extra.elapsedMs }) });
  return { status: 'waiting', stage, reason: gate, returns: ctx.returns, resume, ...(extra.note ? { note: extra.note } : {}) };
}
