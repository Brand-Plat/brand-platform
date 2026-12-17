// The factory's state machine (factory/DECISIONS.md, T0-095). It walks the blueprint for one task by recorded outcomes only:
// every stage returns `pass`, `fail` or `revise`, and the edge with that `x-local.outcome` decides the next stage.
// Every return to `implement` and every plan revision counts against `loopLimit`; one more stops the run. A
// deterministic stage that fails the same way twice in a row also stops it: another attempt is not progress.
// A stage that could not judge or build at all (`waiting`: a provider outage, a machine problem, a question for the
// founder) pauses the run where it is; that is not a return. So does a stop that was asked for.
// Agents, the deterministic stages, the founder's gates and the run record are passed in as ports, so the same
// engine runs real harnesses and the stubs in tests/factory/.

import { StopRequested } from './processes.mjs';

export const OUTCOMES = ['pass', 'fail', 'revise'];
export const STOPPED = 'stopped by request';
// what a run that was killed was doing: a checkpoint is its resume, never reported as a wait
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
  // a run resumed after a founder wait still knows its last failure: what to fix, and whether it repeats
  const ctx = { task, history: [], returns: resume?.returns ?? 0, ...(resume?.lastFailure ? { lastFailure: resume.lastFailure } : {}), ...(resume?.startSha ? { startSha: resume.startSha } : {}) };
  let stage = resume?.stage ?? blueprint.start;
  let step = resume?.step ?? 0;
  let pending = resume?.pending;
  while (stage !== 'end') {
    const def = blueprint.stages[stage];
    if (!def) return stop(ports, ctx, stage, `the blueprint has no stage '${stage}'`);
    if (ports.stopRequested?.()) return wait(ports, ctx, stage, STOPPED, step, pending, { startSha: ctx.startSha });
    step += 1;
    const done = await runStage(ports, def, ctx, pending);
    pending = undefined;
    if (done.waiting) return wait(ports, ctx, stage, done.waiting, step - 1, done.pending, done);
    const { result } = done;
    if (!OUTCOMES.includes(result.outcome)) return stop(ports, ctx, stage, `stage '${stage}' returned '${result.outcome}', not one of ${OUTCOMES.join(', ')}${because(result)}`);
    await ports.record({ step, stage, ...result });
    ctx.history.push({ stage, ...result });
    const edge = def.edges.find((e) => e.outcome === result.outcome);
    if (!edge) return stop(ports, ctx, stage, `stage '${stage}' has no edge for outcome '${result.outcome}'${because(result)}`);
    if (result.outcome !== 'pass') {
      // a branch behind main is not the change's failure: main moving twice is not a stuck run
      const signature = def.deterministic && result.kind !== 'behind' ? failureSignature(stage, result) : undefined;
      if (signature && ctx.lastFailure?.signature === signature) return stop(ports, ctx, stage, `${stage} failed the same way twice in a row (${result.reason}); another attempt would not be progress`);
      result.signature = signature;
      ctx.returns += 1;
      ctx.lastFailure = { stage, ...result };
      if (ctx.returns > blueprint.loopLimit) return stop(ports, ctx, stage, `return ${ctx.returns} exceeds loopLimit ${blueprint.loopLimit}`);
    }
    stage = edge.to;
    if (stage !== 'end') await ports.checkpoint?.({ stage, gate: INTERRUPTED, step, returns: ctx.returns, ...(ctx.lastFailure ? { lastFailure: ctx.lastFailure } : {}) });
  }
  await ports.record({ step: step + 1, stage: 'end', outcome: 'pass', returns: ctx.returns });
  return { status: 'end', stage: 'end', returns: ctx.returns };
}

/**
 * One stage with its founder gates: { result }, or { waiting: <what for> } with what the resume needs. `pending` is the
 * result of a stage that finished before its gate opened. A stop asked for while it ran pauses the run here.
 */
async function runStage(ports, def, ctx, pending) {
  const { name: stage } = def;
  // a gate on changed paths decides before the stage runs (the merge must not start without the founder);
  // a gate on planned paths reads what the stage wrote, so it decides after
  const before = def.gates.filter((g) => g.paths === 'changed');
  const after = def.gates.filter((g) => g.paths !== 'changed');
  let result = pending;
  try {
    const founder = await openGates(ports, before, stage, ctx);
    if (founder.answer === 'waiting') return { waiting: founder.gate };
    if (founder.answer === 'revise') return { result: { outcome: 'revise', reason: `${founder.gate}: ${founder.note ?? 'the founder asked for changes'}` } };
    ctx.founderApproved = founder.answer === 'approved';
    result ??= def.deterministic ? await runDeterministic(ports, stage, ctx) : await ports.agent(stage, def.worker, ctx);
    if (result.outcome === 'waiting') return { waiting: ports.stopRequested?.() ? STOPPED : result.reason, startSha: result.startSha, usage: result.usage };
    if (result.outcome === 'pass' && after.length) {
      const gate = await openGates(ports, after, stage, ctx);
      if (gate.answer === 'waiting') return { waiting: gate.gate, pending: result };
      if (gate.answer === 'revise') return { result: { ...result, outcome: 'revise', reason: `${gate.gate}: ${gate.note ?? 'the founder asked for changes'}` } };
    }
    return { result };
  } catch (e) {
    if (!(e instanceof StopRequested)) throw e;
    return { waiting: STOPPED, pending: result, startSha: ctx.startSha };
  }
}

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
      // node's TAP reporter: `duration_ms: 1.2` and `# duration_ms 2497.7`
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

/** The founder's answer across a stage's gates: the first gate that opens decides. */
async function openGates(ports, gates, stage, ctx) {
  for (const gate of gates) {
    const answer = await ports.gate(stage, gate, ctx);
    if (answer.opened) return { gate: gate.name, answer: answer.answer, note: answer.note };
  }
  return { answer: 'closed' };
}

async function stop(ports, ctx, stage, reason) {
  await ports.record({ step: 'final', stage, outcome: 'stopped', reason, returns: ctx.returns });
  return { status: 'stopped', stage, reason, returns: ctx.returns };
}

/** What a paused run says it waits for. */
function waitReason(gate) {
  if (gate.startsWith('provider outage')) return `waiting for the provider: ${gate}`;
  if (gate.startsWith('machine problem') || gate === STOPPED) return `paused: ${gate}`;
  return `waiting for the founder at ${gate}`;
}

// a waiting run records where to resume: the stage, the step before it and, after a gate, the stage's own result.
// `extra`: the head before an implement attempt an outage interrupted (`startSha`), and
// what the interrupted launch cost (`usage`)
async function wait(ports, ctx, stage, gate, step, pending, extra = {}) {
  const resume = { stage, gate, step, returns: ctx.returns, ...(pending ? { pending } : {}), ...(ctx.lastFailure ? { lastFailure: ctx.lastFailure } : {}), ...(extra.startSha ? { startSha: extra.startSha } : {}) };
  const reason = waitReason(String(gate));
  await ports.record({ step: 'final', stage, outcome: 'waiting', reason, resume, ...(extra.usage ? { usage: extra.usage } : {}) });
  return { status: 'waiting', stage, reason: gate, returns: ctx.returns, resume };
}
