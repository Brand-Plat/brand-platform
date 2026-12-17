// One agent stage of a factory run (factory/DECISIONS.md item 5): what an agent is given, how it is launched, and
// how its result becomes an outcome. git, the agent launcher and the run record are ports, so the same code runs
// real harnesses in tools/factory/run.mjs and stubs in tests/factory/runtime.test.mjs.
import { chooseHarness, CHECK_STAGES, diffInput, FALLBACK_REVIEWER, fallbackEffort, providerOutage, READ_ONLY, readLabel, readPlan, readVerdict, reviewChecklist, SCORE, scorerPrompt, stagePrompt, taskStage } from './harness.mjs';

/**
 * Why a stage that may not change the worktree did, comparing what git showed before and after it: a moved head;
 * a status line that was not there before (a file left untracked by an earlier step is not the stage's doing); or,
 * with the same status, different content in the files that were already changed (`digest` of their diff).
 */
export function worktreeChange({ before, after, statusBefore = '', statusAfter = '', digestBefore = '', digestAfter = '' }) {
  if (after !== before) return `the head moved from ${before} to ${after} during a stage that may not commit`;
  const known = new Set(lines(statusBefore));
  const added = lines(statusAfter).filter((l) => !known.has(l));
  if (added.length) return `the stage changed files in the worktree:\n${added.join('\n')}`;
  if (digestAfter !== digestBefore) return `the stage changed files that were already changed:\n${lines(statusAfter).join('\n')}`;
  return null;
}

const lines = (text) => String(text).split(/\r?\n/).map((l) => l.trimEnd()).filter(Boolean);

const REVIEWS = new Set(['review', 'cross-review']);

const CHECKLIST_INTRO = (stage) => `The questions of the review-enforced rules for stage ${stage} and earlier (docs/process/rule-register.yaml; gates already proved the rest). Answer each question whose area the diff touches; list the others in one line as not touched.`;

/**
 * The agent port for runTask, and the grader. `ports`:
 * - git: { head(), status(), digest(), diff(), changedFiles() }: status lists every untracked file; digest is a
 *   hash of the content of every changed and untracked file
 * - launch({ type, stage, model, prompt, withIdentity, name, effort }) => { code, stderr, stdout, text, error, usage }:
 *   runs one headless agent; `text` is its final message, `error` why that could not be read
 * - records: { read(name), save(name, text) } for the run record directory
 * - hasApp(), sensitiveModules(files), recorded(stage): the last recorded step of a stage from an earlier invocation
 * - now(): the time grades are stamped with
 */
export function makeAgentStage({ task, workers, stageText, scorers, harnesses, builderType, register, ports }) {
  const { git, launch, records } = ports;
  const verdicts = {};

  const snapshot = async () => ({ head: await git.head(), status: await git.status(), digest: await git.digest() });
  const changeSince = (a, b) => worktreeChange({ before: a.head, after: b.head, statusBefore: a.status, statusAfter: b.status, digestBefore: a.digest, digestAfter: b.digest });

  const otherProvider = (graded) => Object.entries(harnesses).find(([t, h]) => h.provider !== harnesses[graded]?.provider && t !== 'antigravity')?.[0] ?? builderType;

  /**
   * Grades a stage or the whole run with a scorer, on a provider other than the one graded where one is configured
   * (a model grading its own family's work is too lenient). Advisory: a grade never changes an outcome; it is the
   * factory's eval record in scores.json. A grader that changes the worktree is recorded as such.
   */
  const grade = async (scorerName, gradedHarness, material) => {
    const scorer = scorers[scorerName];
    if (!scorer) return undefined;
    const type = otherProvider(gradedHarness);
    const entry = { scorer: scorerName, harness: type, at: ports.now() };
    const before = await snapshot();
    try {
      const out = await launch({ type, stage: SCORE, prompt: scorerPrompt({ scorer, material }), name: `score-${scorerName}` });
      entry.usage = out.usage;
      if (out.code !== 0) entry.error = `${type} exited ${out.code}`;
      else if (out.error) entry.error = out.error;
      else Object.assign(entry, readLabel(out.text, scorer));
    } catch (e) {
      entry.error = e.message;
    }
    const touched = changeSince(before, await snapshot());
    if (touched) entry.error = entry.changedWorktree = `the grader changed the worktree: ${touched}`;
    let earlier = [];
    try {
      earlier = JSON.parse(records.read('scores.json') ?? '[]');
    } catch {
      entry.note = 'scores.json could not be read and was started again';
    }
    records.save('scores.json', `${JSON.stringify([...earlier, entry], null, 2)}\n`);
    return entry;
  };

  const inputsFor = async (stage, ctx) => {
    const inputs = {};
    if (stage !== 'plan') inputs['The approved plan'] = records.read('plan.md') ?? '';
    if (ctx.lastFailure && ['plan', 'implement'].includes(stage)) inputs['Why the run came back'] = `${ctx.lastFailure.stage}: ${ctx.lastFailure.reason ?? ''}\n\n${ctx.lastFailure.log ?? ''}`;
    // the builder and the planner see what earlier attempts did; the judges do not, so they stay independent
    const progress = records.read('progress.md');
    if (['plan', 'implement'].includes(stage) && progress) inputs['The run so far'] = progress;
    if (CHECK_STAGES.has(stage)) {
      inputs['verify.json'] = records.read('verify.json') ?? '';
      inputs['The diff against main'] = diffInput(await git.diff());
    }
    if (stage === 'review' || stage === 'cross-review') {
      inputs['audit-tests.md'] = records.read('audit-tests.md') ?? '';
      inputs['Review checklist'] = `${CHECKLIST_INTRO(taskStage(task))}\n\n${reviewChecklist(register, taskStage(task))}`;
    }
    return inputs;
  };

  const harnessFor = async (stage, worker, ctx) => {
    const sensitive = stage === 'review' ? await ports.sensitiveModules(await git.changedFiles()) : [];
    const reviewRun = stage === 'cross-review' ? (ctx.history.findLast((h) => h.stage === 'review') ?? ports.recorded('review')) : undefined;
    const reviewProvider = reviewRun?.harness ? harnesses[reviewRun.harness]?.provider : undefined;
    return chooseHarness({ stage, worker, builderProvider: harnesses[builderType].provider, sensitive, harnesses, reviewProvider });
  };

  /** What the stage's final message means for the run. */
  const outcomeOf = async (stage, ctx, { type, text, sha, usage }) => {
    if (stage === 'plan') {
      const { plan, problems } = readPlan(text, task.id);
      if (problems) return { outcome: 'revise', reason: `the plan does not pass: ${problems.join('; ')}`, harness: type, usage };
      ctx.plan = plan;
      return { outcome: 'pass', harness: type, usage, toGrade: ['plan-quality', { 'The plan': text, 'The task': JSON.stringify(task, null, 2) }] };
    }
    if (stage === 'implement') {
      const after = await git.head();
      const dirty = (await git.status()).trimEnd(); // trimEnd: porcelain's leading space is part of the status
      // a first attempt or a return that commits nothing changed nothing; running every check again is not progress
      if (after === sha) return { outcome: 'fail', reason: ctx.history.some((h) => h.stage === 'implement') ? 'implement made no new commit on a return' : 'implement made no commit', harness: type, usage };
      if (dirty) return { outcome: 'fail', reason: `uncommitted changes remain:\n${dirty}`, harness: type, usage };
      return { outcome: 'pass', sha: after, harness: type, usage };
    }
    const v = readVerdict(text, sha, stage);
    const toGrade = stage === 'review' ? ['review-quality', { 'The review': text, 'The diff against main': diffInput(await git.diff()) }] : undefined;
    // a failed judgement's findings are what the implementer must fix
    return { ...v, ...(v.outcome === 'fail' ? { log: text.slice(-8000) } : {}), harness: type, usage, toGrade };
  };

  const runStage = async (stage, worker, ctx, sha) => {
    // whether an app exists is a fact the runtime reads, not an agent's verdict (factory/stages/e2e.md)
    if (stage === 'e2e' && !ports.hasApp()) {
      records.save('e2e.md', `No runnable app exists under apps/ (no apps/<name>/package.json); the runtime recorded this without an agent.\n\nVERDICT: NO-APP ${sha}\n`);
      return { outcome: 'pass', verdict: 'NO-APP', reason: 'no app under apps/' };
    }
    let type = await harnessFor(stage, worker, ctx);
    const prompt = stagePrompt({ workerText: worker.text, stageText: stageText[stage], task, stageFile: `${stage}.md`, headSha: stage === 'plan' ? undefined : sha, inputs: await inputsFor(stage, ctx) });
    let out = await launch({ type, stage, model: type === worker.harness.type ? worker.harness.model : undefined, prompt, withIdentity: !READ_ONLY.has(stage), name: stage });
    records.save(`${stage}.log`, `exit ${out.code}\n${out.stderr ?? ''}`);
    // a provider that cannot serve the run is an outage, not a judgement: a review goes on in a fresh Claude Code
    // session, given the same prompt and never the other review; anything else pauses until the provider is back
    let fallback;
    const outage = providerOutage(type, out);
    if (outage) {
      // an implementer that committed before the outage keeps that commit: the resumed attempt is measured from here
      if (!REVIEWS.has(stage) || type === FALLBACK_REVIEWER || !harnesses[FALLBACK_REVIEWER]) return { outcome: 'waiting', reason: `provider outage: ${type}: ${outage}`, harness: type, usage: out.usage, ...(stage === 'implement' ? { startSha: ctx.startSha ?? sha } : {}) };
      const effort = fallbackEffort(await ports.sensitiveModules(await git.changedFiles()));
      fallback = { from: type, outage, effort };
      type = FALLBACK_REVIEWER;
      // the reviewer's own model when it is a Claude Code worker, so money code is not reviewed on a weaker default
      out = await launch({ type, stage, model: worker.harness.type === type ? worker.harness.model : undefined, prompt, withIdentity: false, name: `${stage}-fallback`, effort });
      records.save(`${stage}-fallback.log`, `exit ${out.code}\n${out.stderr ?? ''}`);
      const again = providerOutage(type, out);
      if (again) return { outcome: 'waiting', reason: `provider outage: ${fallback.from}: ${outage}; ${type}: ${again}`, harness: type, usage: out.usage, fallback };
    }
    const failed = stage === 'plan' ? 'revise' : 'fail';
    if (out.code !== 0) return { outcome: failed, reason: `${type} exited ${out.code}`, log: String(out.stderr ?? '').slice(-4000), harness: type, usage: out.usage, ...(fallback ? { fallback } : {}) };
    if (out.error) return { outcome: failed, reason: out.error, harness: type, usage: out.usage, ...(fallback ? { fallback } : {}) };
    records.save(`${stage}.md`, out.text.endsWith('\n') ? out.text : `${out.text}\n`);
    // a resumed implement is measured from the head before the attempt the outage interrupted
    const since = stage === 'implement' ? (ctx.startSha ?? sha) : sha;
    if (stage === 'implement') delete ctx.startSha;
    const result = await outcomeOf(stage, ctx, { type, text: out.text, sha: since, usage: out.usage });
    return fallback ? { ...result, fallback } : result;
  };

  /** runTask's agent port. A stage that may not change the worktree has its result refused if it did, on every path. */
  const agent = async (stage, workerName, ctx) => {
    // after GitHub merged main into the branch there is nothing to implement; the new head goes through verify
    if (stage === 'implement' && ctx.lastFailure?.kind === 'behind') return { outcome: 'pass', reason: 'the branch was updated from main' };
    const before = READ_ONLY.has(stage) ? await snapshot() : undefined;
    const sha = before?.head ?? (await git.head());
    const { toGrade, ...result } = await runStage(stage, workers[workerName], ctx, sha);
    if (before) {
      const touched = changeSince(before, await snapshot());
      if (touched) return { outcome: 'error', reason: `${stage}: ${touched}`, harness: result.harness, usage: result.usage };
    }
    if (result.verdict) verdicts[stage] = result.verdict;
    // graded after the stage's own check, so a grader's edit is blamed on the grader, not the stage. The grade never
    // changes the outcome, but a changed worktree stops the run, as it does after a judge
    const graded = toGrade ? await grade(toGrade[0], result.harness, toGrade[1]) : undefined;
    if (graded?.changedWorktree) return { outcome: 'error', reason: `the ${toGrade[0]} grader after ${stage}: ${graded.changedWorktree}`, harness: result.harness, usage: result.usage };
    return result;
  };

  return { agent, grade, verdicts };
}
