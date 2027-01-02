// One agent stage of a factory run (factory/DECISIONS.md item 5): what an agent is given, how it is launched, and
// how its result becomes an outcome. git, the agent launcher and the run record are ports, so the same code runs
// real harnesses in tools/factory/run.mjs and stubs in tests/factory/runtime.test.mjs.
import { createHash } from 'node:crypto';
import { BUILDERS, chooseHarness, CHECK_STAGES, DEEP_FILES, diffInput, FALLBACK_REVIEWER, founderQuestion, isDeep, normalizePlan, providerOutage, READ_ONLY, readLabel, readPlan, readVerdict, reviewChecklist, reviewReasons, SCORE, scorerPrompt, stageModel, stagePrompt, STAGE_VERDICTS, taskStage } from './harness.mjs';
import { isSha, machineProblem, worktreeGone } from './stages.mjs';
import { MachineProblem } from './processes.mjs';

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

const logOf = (out) => `exit ${out.code}\n${out.stderr ?? ''}${out.stdout ? `\n${out.stdout}` : ''}`;

const DIFF = 'The diff against main';

const lines = (text) => String(text).split(/\r?\n/).map((l) => l.trimEnd()).filter(Boolean);

const REVIEWS = new Set(['review']);

/** What sent the run back to `stage`. What sent a plan back is settled by the time the build starts (FD-024). */
const cameBack = (stage, { lastFailure }) => (stage === 'implement' && ['plan', 'plan-review'].includes(lastFailure?.stage) ? undefined : lastFailure);

/** What the founder is asked when implement made no commit: what it was given, and what the run needs decided. */
export function noCommitQuestion(ctx) {
  const back = cameBack('implement', ctx);
  const why = back ? ` The run came back from ${back.stage}: ${back.reason ?? 'no reason recorded'}.` : '';
  const what = ctx.history.some((h) => h.stage === 'implement') || back ? 'implement made no new commit on a return' : 'implement made no commit';
  return `${what}.${why} Its final message (implement.md) says why. Answer with what to change, or that nothing needs to change.`;
}

/**
 * Two launches' usage as one step's. Claude Code reports a resumed session's total cost so far, so the same session's
 * later launch carries the cost of both; turns, time and tokens are each launch's own and add up.
 */
export function addUsage(a, b) {
  if (!a || !b) return b ?? a;
  const same = a.sessionId !== undefined && a.sessionId === b.sessionId;
  const sum = (k) => Number(a[k] ?? 0) + Number(b[k] ?? 0);
  const tokens = a.tokens || b.tokens ? Object.fromEntries(['input', 'output', 'cacheRead', 'cacheWrite'].map((k) => [k, Number(a.tokens?.[k] ?? 0) + Number(b.tokens?.[k] ?? 0)])) : undefined;
  return { costUsd: same ? b.costUsd : sum('costUsd'), turns: sum('turns'), durationMs: sum('durationMs'), ...(b.sessionId ?? a.sessionId ? { sessionId: b.sessionId ?? a.sessionId } : {}), ...(tokens ? { tokens } : {}) };
}

const ANSWERS = 'founder-answers.json';
export const ANSWER_GATE = 'founder_answer: ';

// a stage past the builder's: a run that reached one after an answer has used it (FD-018)
const PAST_BUILDING = (s) => typeof s.step === 'number' && !BUILDERS.has(s.stage);

/**
 * The founder's answers no finished attempt has used yet. An answer is used once the run record holds a later implement
 * step that passed, asked again, or failed in a fix after the answer was used (`answerUsed`), or any later step past
 * implement: an answer that sent a stopped run on at verify must not let a later return pass without a commit (FD-018). It is read from the record,
 * not kept as a mark on the answer, so a run killed before its step was saved still has the answer (FD-001 item 5; run
 * T0-015, 2026-12-25).
 */
export function openAnswers(answers, steps) {
  const settled = (steps ?? []).findLast((s) => PAST_BUILDING(s) || s.stage === 'implement' && (s.outcome === 'pass' || s.answerUsed || String(s.resume?.gate ?? '').startsWith(ANSWER_GATE)));
  return (answers ?? []).filter((a) => !settled || a.at > settled.at);
}

const IMPLEMENT_START = 'implement-start.txt';
// the commit implement's checks are running on, and what the attempt that made it cost: a run killed during the checks
// goes back to the checks, not to an agent with nothing left to do (FD-018; run T0-030 paid $15 and two hours for one)
const CHECKING = 'implement-checking.json';
// every test audit (FD-016) and review (FD-017) of the run that gave a verdict, one numbered file each: a later one reads them
const EARLIER = {
  'plan-review': { file: 'plan-review-earlier', input: 'Earlier reviews of this plan' },
  'audit-tests': { file: 'audit-tests-earlier', input: 'Earlier test audits of this change' },
  review: { file: 'review-earlier', input: 'Earlier reviews of this change' },
};
// what goes back to the builder of a judge's report: its findings come first, so a cut takes the end (FD-016)
const REPORT_LIMIT = 40000;
const report = (text) => (text.length > REPORT_LIMIT ? `${text.slice(0, REPORT_LIMIT)}\n\n[Cut: the report has ${text.length} characters.]` : text);
// the builder's Claude Code session, which plan and implement continue when x-local.builderSession is resume (T0-151)
const SESSION = 'builder-session.json';

/** What the plan review said, for the plan with this hash: founder_plan opens on anything but a PASS for it (FD-024). */
export const PLAN_REVIEW = 'plan-review.json';
export const planHash = (text) => createHash('sha256').update(text).digest('hex');

const MAIN_SKILLS = "For this stage every skill folder in the worktree (.claude/skills, .agents/skills, and any below another folder) holds main's skills, so you work by main's rules; git status shows those files as changed, which is not part of the change. Read a skill as the branch has it with `git show HEAD:<path>`. A gate that reads the skills may give a different result here than in verify; verify.json is the record of the gates.";

const CHECKLIST_INTRO = (stage) => `The questions of the review-enforced rules for stage ${stage} and earlier (docs/process/rules/; gates already proved the rest). Answer each question whose area the diff touches; list the others in one line as not touched.`;

/**
 * The agent port for runTask, and the grader. `ports`:
 * - git: { head(), status(), digest(), diff(), changedFiles() }: status lists every untracked file; digest is a
 *   hash of the content of every changed and untracked file
 * - launch({ type, stage, model, prompt, withIdentity, name, effort }) => { code, stderr, stdout, text, error, usage }:
 *   runs one headless agent; `text` is its final message, `error` why that could not be read
 * - records: { read(name), save(name, text) } for the run record directory
 * - dependencyUpdates(files) => the dependency updates that need a review (dependencies.mjs)
 * - hasApp(), hasSuite(), sensitiveModules(files), steps(): the steps in the run record, each with its time
 * - checkTitle(title) => problems: what tools/check_commit.py says of the plan's title as a pull request title (T0-152)
 * - now(): the time grades are stamped with
 * - instructions: { useMain() => why it could not | undefined, restore() }: puts main's skills in the worktree for a
 *   read-only stage and the branch's back after it (./instructions.mjs)
 * `models`: { tiers: { quick, final }, stages: { <stage>: 'quick' | 'final' } } from factory.yaml.
 * - check(ctx) => verify's result for the head (optional): the checks verify runs, which implement must pass before it
 *   hands off (FD-003)
 * `builderSession`: factory.yaml x-local.builderSession; 'resume' keeps the builder in one Claude Code session.
 * `innerChecks`: factory.yaml x-local.innerChecks; how many times implement is sent back to fix verify's checks inside
 * its own stage before the run moves on to verify. 0 or absent: implement hands off without them.
 */
export function makeAgentStage({ task, workers, stageText, scorers, harnesses, builderType, register, models, builderSession, innerChecks = 0, panels = {}, ports }) {
  const { git, launch, records } = ports;
  const verdicts = {};
  // the builder session the last builder launch ran in, recorded on its step for pnpm factory pending (T0-151)
  let lastSession;

  // a head that cannot be read is a worktree that is gone, which its callers report as that (FD-001 item 5)
  const snapshot = async () => {
    const head = await git.head();
    return isSha(head) ? { head, status: await git.status(), digest: await git.digest() } : { head };
  };
  /** What `work` returns, or the pause when git failed in it; `more` keeps the harness and cost of an agent that ran (FD-001 item 5). */
  const orPause = async (work, more) => {
    try {
      return await work();
    } catch (e) {
      if (e instanceof MachineProblem) return machineProblem(e.message, more);
      throw e;
    }
  };
  const changeSince = (a, b) => worktreeChange({ before: a.head, after: b.head, statusBefore: a.status, statusAfter: b.status, digestBefore: a.digest, digestAfter: b.digest });

  const tiers = models?.tiers ?? {};

  let onMainDepth = 0;
  const swap = (step) => {
    try {
      return step() || undefined;
    } catch (e) {
      return e.message;
    }
  };
  /**
   * Runs `work` with main's skills in the worktree. `refused(why, done)` gives the result when git could not put them
   * there, or could not put the branch's back after `work` returned `done`; the next run then puts them back first
   * (judgeInstructions, FD-001 item 5).
   */
  const onMain = async (work, refused) => {
    if (onMainDepth) return work();
    const why = swap(() => ports.instructions.useMain());
    if (why) return refused(why);
    onMainDepth += 1;
    let stuck;
    let done;
    try {
      done = await work();
    } finally {
      onMainDepth -= 1;
      stuck = swap(() => void ports.instructions.restore());
    }
    return stuck ? refused(stuck, done) : done;
  };

  const grade = async (scorerName, material) => {
    const scorer = scorers[scorerName];
    if (!scorer) return undefined;
    const type = harnesses['claude-code'] ? 'claude-code' : builderType;
    const entry = { scorer: scorerName, harness: type, at: ports.now() };
    return saveGrade(
      await onMain(
        () => gradeOn(scorer, material, type, entry),
        (why, graded = entry) => ({ ...graded, error: graded.error ?? why }),
      ),
    );
  };

  const gradeOn = async (scorer, material, type, entry) => {
    const scorerName = entry.scorer;
    const before = await orPause(snapshot);
    if (before.outcome) return { ...entry, error: before.reason };
    try {
      const out = await launch({ type, stage: SCORE, ...(type === 'claude-code' ? { model: tiers.quick, effort: 'high' } : {}), prompt: scorerPrompt({ scorer, material: { ...material, 'The skills in the worktree': MAIN_SKILLS } }), name: `score-${scorerName}` });
      entry.usage = out.usage;
      if (out.code !== 0) entry.error = `${type} exited ${out.code}`;
      else if (out.error) entry.error = out.error;
      else {
        const grade = readLabel(out.text, scorer);
        const lines = String(out.text).trimEnd().split(/\r?\n/);
        // the last line is the label, unless there was none to read (FD-023)
        const said = grade.error ? lines : lines.slice(0, -1);
        Object.assign(entry, grade, { reason: said.join('\n').trim().slice(-2000) });
      }
    } catch (e) {
      entry.error = e.message;
    }
    const after = await orPause(snapshot);
    if (after.outcome) {
      entry.error = entry.unchecked = `${after.reason}; whether the grader changed the worktree is not known`;
      return entry;
    }
    const touched = isSha(after.head) ? changeSince(before, after) : undefined;
    if (touched) entry.error = entry.changedWorktree = `the grader changed the worktree: ${touched}`;
    return entry;
  };

  const saveGrade = (entry) => {
    let earlier = [];
    try {
      earlier = JSON.parse(records.read('scores.json') ?? '[]');
    } catch {
      entry.note = 'scores.json could not be read and was started again';
    }
    records.save('scores.json', `${JSON.stringify([...earlier, entry], null, 2)}\n`);
    return entry;
  };

  const answers = () => JSON.parse(records.read(ANSWERS) ?? '[]');

  // read from the run record, so a first audit or review whose step was never saved is done again as the first one
  // (FD-016, FD-017); a change that needed no review was not judged by one
  const judged = (stage) => (ports.steps() ?? []).filter((s) => s.stage === stage && s.verdict && s.verdict !== 'SHALLOW').length;
  // a run's first review is the one that looks at everything; run T0-030 paid seven graders for one label (FD-018)
  const gradesReview = (stage) => stage === 'review' && !judged('review');
  // numbered by the recorded verdicts, so one done again after a stop replaces its own unsaved report (FD-017)
  const earlierFile = (stage, n) => `${EARLIER[stage].file}-${n}.md`;
  const earlierReports = (stage) => Array.from({ length: judged(stage) }, (_, i) => records.read(earlierFile(stage, i + 1))).filter(Boolean).join('\n---\n\n');

  const sessionToResume = (stage, type) => {
    if (builderSession !== 'resume' || !BUILDERS.has(stage) || type !== 'claude-code') return undefined;
    try {
      return JSON.parse(records.read(SESSION) ?? 'null')?.sessionId || undefined;
    } catch {
      return undefined;
    }
  };

  // the founder speaks at founder_plan, which is a step, or to a run that stopped, which is a saved answer (FD-024)
  const sinceFounder = () => {
    const steps = ports.steps() ?? [];
    const answeredAt = answers().at(-1)?.at;
    return steps.slice(steps.findLastIndex((s) => s.byFounder) + 1).filter((s) => !(s.at <= answeredAt));
  };
  const founderOnPlan = () => [...(ports.steps() ?? []).filter((s) => s.byFounder && ['plan', 'plan-review'].includes(s.stage)).map((s) => s.reason), ...answers().map((a) => a.note)].map((said) => `- ${said}`).join('\n');

  const inputsFor = async (stage, ctx) => {
    const inputs = {};
    if (stage === 'plan-review') {
      inputs['The plan'] = records.read('plan.md') ?? '';
      const decided = founderOnPlan();
      if (decided) inputs["The founder's decisions on this plan"] = decided;
    } else if (stage !== 'plan') inputs['The approved plan'] = records.read('plan.md') ?? '';
    const back = ['plan', 'implement'].includes(stage) && cameBack(stage, ctx);
    if (back) inputs['Why the run came back'] = `${back.stage}: ${back.reason ?? ''}\n\n${back.log ?? ''}`;
    const progress = records.read('progress.md');
    if (['plan', 'implement'].includes(stage) && progress) inputs['The run so far'] = progress;
    const answered = answers();
    if (['plan', 'implement'].includes(stage) && answered.length) inputs["The founder's answers"] = answered.map((a) => `- You asked: ${a.question}\n  The founder: ${a.note}`).join('\n');
    // its list for the builder is the tests the plan forgot: the builder writes them, and the test audit looks for them (FD-024)
    // the planner gets it with the founder's answer; the review that sent the plan back itself is the log above
    const planReview = (['implement', 'audit-tests'].includes(stage) || (stage === 'plan' && !back?.ownCap)) && records.read('plan-review.md');
    if (planReview) inputs['plan-review.md'] = planReview;
    if (CHECK_STAGES.has(stage)) {
      if (answered.length) inputs["The founder's decisions on this change"] = answered.map((a) => `- ${a.note}`).join('\n');
      inputs['verify.json'] = records.read('verify.json') ?? '';
      inputs[DIFF] = diffInput(await git.diff());
    }
    const earlier = EARLIER[stage] && earlierReports(stage);
    if (earlier) inputs[EARLIER[stage].input] = earlier;
    if (READ_ONLY.has(stage)) inputs['The skills in the worktree'] = MAIN_SKILLS;
    if (stage === 'review') {
      inputs['Why this change is reviewed'] = records.read('review-reasons.md') ?? '';
      inputs['audit-tests.md'] = records.read('audit-tests.md') ?? '';
      // e2e runs before review (FD-005), so the reviewers read how the change behaved in the running app
      inputs['e2e.md'] = records.read('e2e.md') ?? '';
      inputs['Review checklist'] = `${CHECKLIST_INTRO(taskStage(task))}\n\n${reviewChecklist(register, taskStage(task))}`;
    }
    return inputs;
  };

  const modelFor = async (stage, worker, type, fallbackTier) => {
    const workerModel = type === worker.harness.type ? worker.harness.model : undefined;
    const tier = type === 'claude-code' ? (models?.stages?.[stage] ?? fallbackTier) : undefined;
    if (!tier) return { model: workerModel, ...(workerModel && worker.harness.reasoningLevel ? { effort: worker.harness.reasoningLevel } : {}) };
    const files = await git.changedFiles();
    return stageModel({ tier, tiers, deep: isDeep({ sensitive: await ports.sensitiveModules(files), files }), workerModel });
  };

  const outcomeOf = async (stage, ctx, { type, text, sha, usage, diff }) => {
    if (stage === 'plan') {
      const { plan, problems } = readPlan(text, task.id);
      if (problems) return { outcome: 'revise', reason: `the plan does not pass: ${problems.join('; ')}`, harness: type, usage };
      // the title becomes the pull request title, and only the planner can change it (T0-152, run T0-070 2e436a34)
      const titled = (await ports.checkTitle?.(plan.title)) ?? [];
      if (titled.length) return { outcome: 'revise', reason: `the plan's title, which becomes the pull request title, does not pass tools/check_commit.py: ${titled.join('; ')}`, harness: type, usage };
      ctx.plan = plan;
      return { outcome: 'pass', harness: type, usage, toGrade: ['plan-quality', { 'The plan': text, 'The task': JSON.stringify(task, null, 2) }] };
    }
    if (stage === 'implement') {
      const question = founderQuestion(text);
      if (question) return { outcome: 'waiting', asked: true, reason: `${ANSWER_GATE}${question}`, harness: type, usage, startSha: sha };
      const after = await git.head();
      if (!isSha(after)) return worktreeGone({ harness: type, usage, startSha: sha });
      const dirty = (await git.status()).trimEnd();
      const open = ctx.answerUsed ? [] : openAnswers(answers(), ports.steps());
      // an implementer that changes nothing cannot or will not fix what it was given: the founder decides, the run
      // waits (FD-003; runs T0-125 and T0-133 stopped here for want of a next step)
      const ruled = async () => open.length > 0 && (await git.changedFiles()).length > 0;
      if (after === sha && !(await ruled())) return { outcome: 'waiting', reason: `${ANSWER_GATE}${noCommitQuestion(ctx)}`, harness: type, usage, startSha: sha };
      if (dirty) return { outcome: 'fail', reason: `uncommitted changes remain:\n${dirty}`, harness: type, usage };
      return { outcome: 'pass', sha: after, ...(after === sha ? { reason: "nothing to change after the founder's answer" } : {}), harness: type, usage };
    }
    const v = readVerdict(text, sha, stage);
    if (!v.verdict) return { outcome: 'waiting', reason: `machine problem: ${stage} gave no verdict: ${v.reason}`, harness: type, usage };
    const toGrade = gradesReview(stage) ? ['review-quality', { 'The review': text, [DIFF]: diff }] : undefined;
    return { ...v, ...(v.outcome === 'fail' ? { log: report(text) } : {}), harness: type, usage, toGrade };
  };

  /**
   * A review by a panel (FD-004), or the first test audit by two auditors (FD-016): each member is a fresh session on
   * its own harness and model, given the same prompt and never another member's report, all at once. Any CHANGES
   * REQUESTED or FAIL fails the stage; it passes when every member that answered approved. A member that could not
   * answer (outage, crash, missing program) is recorded and left out; with no answer at all, or a report without a
   * verdict that counts and none beside it that sends the work back, the run waits. The stage's file holds every
   * member's report and the panel's VERDICT line. Everything git must say is read before the first member starts, so a
   * failed read never ends a panel that is running.
   */
  const runPanel = async (stage, worker, ctx, sha, panel) => {
    const inputs = await inputsFor(stage, ctx);
    const prompt = stagePrompt({ workerText: worker.text, stageText: stageText[stage], task, stageFile: `${stage}.md`, headSha: sha, inputs });
    const tiersOf = await Promise.all(panel.map(async (m) => (m.model && !['quick', 'final'].includes(m.model) ? { model: m.model } : modelFor(stage, worker, m.harness, m.model ?? 'final'))));
    const members = await Promise.all(panel.map(async (member, i) => {
      const n = i + 1;
      const type = member.harness;
      if (!harnesses[type]) return { n, type, problem: `no harness ${type} in x-local.harnesses` };
      const model = member.effort ? { ...tiersOf[i], effort: member.effort } : tiersOf[i];
      const out = await launch({ type, stage, ...model, prompt, withIdentity: false, name: `${stage}-${n}` });
      records.save(`${stage}-${n}.log`, logOf(out));
      const problem = providerOutage(type, out) ?? (out.code !== 0 ? `${type} exited ${out.code}` : out.error);
      if (problem) return { n, type, model: model.model, problem, usage: out.usage };
      records.save(`${stage}-${n}.md`, out.text.endsWith('\n') ? out.text : `${out.text}\n`);
      return { n, type, model: model.model, text: out.text, usage: out.usage, ...readVerdict(out.text, sha, stage) };
    }));
    const usage = members.reduce((u, m) => addUsage(u, m.usage), undefined);
    const answered = members.filter((m) => m.verdict);
    const label = (m) => `${stage === 'review' ? 'reviewer' : 'auditor'} ${m.n} (${m.type}${m.model ? `, ${m.model}` : ''})`;
    const missing = members.filter((m) => !m.verdict).map((m) => `${label(m)}: ${m.problem ?? m.reason}`);
    const failed = answered.filter((m) => m.outcome === 'fail');
    // a member that reported without a verdict that counts may have found a problem: a pass from the other does not
    // settle that, so the run waits; a fail from the other sends the work back at once, with both reports (FD-016, FD-017)
    const unclear = members.filter((m) => m.text !== undefined && !m.verdict);
    if (unclear.length && !failed.length) return { outcome: 'waiting', reason: `machine problem: ${stage} gave no verdict: ${unclear.map((m) => `${label(m)}: ${m.reason} (see ${stage}-${m.n}.md)`).join('; ')}`, harness: members[0].type, usage };
    if (!answered.length) return { outcome: 'waiting', reason: `machine problem: no ${stage} panel member gave a verdict: ${missing.join('; ')}`, harness: members[0]?.type, usage };
    const verdict = STAGE_VERDICTS[stage][failed.length ? 1 : 0];
    // the builder fixes everything the test audits found in one return, notes included; an approval has nothing to fix (FD-016)
    const sentBack = stage === 'review' ? [...failed, ...unclear] : [...answered, ...unclear];
    const text = [...[...answered, ...unclear].map((m) => `## ${label(m)}: ${m.verdict ?? 'no verdict that counts'}\n\n${m.text.trim()}`), ...(missing.length ? [`## Not answered\n\n${missing.map((x) => `- ${x}`).join('\n')}`] : []), `VERDICT: ${verdict} ${sha}`].join('\n\n');
    records.save(`${stage}.md`, `${text}\n`);
    const builderProvider = harnesses[builderType]?.provider;
    const named = answered.find((m) => harnesses[m.type]?.provider !== builderProvider) ?? answered[0];
    const toGrade = gradesReview(stage) ? ['review-quality', { 'The review': text, [DIFF]: inputs[DIFF] }] : undefined;
    return { outcome: failed.length ? 'fail' : 'pass', verdict, harness: named.type, usage, toGrade, panel: members.map((m) => ({ n: m.n, harness: m.type, model: m.model, verdict: m.verdict ?? null, ...(m.verdict ? {} : { problem: m.problem ?? m.reason }) })), ...(failed.length ? { log: sentBack.map((m) => `${label(m)}:\n${report(m.text)}`).join('\n\n') } : {}) };
  };

  /**
   * The review of a plan before anyone builds it (FD-024). A gap goes back to the planner once since the founder last
   * spoke; after that the stage ends and founder_plan opens, as it does when nobody could review the plan: a provider
   * that is out must not let a plan through, nor hold up a founder who wants to decide.
   */
  const runPlanReview = async (worker, ctx, sha) => {
    const stage = 'plan-review';
    const type = chooseHarness({ worker });
    const prompt = stagePrompt({ workerText: worker.text, stageText: stageText[stage], task, stageFile: `${stage}.md`, headSha: sha, inputs: await inputsFor(stage, ctx) });
    const end = (verdict, result) => {
      records.save(PLAN_REVIEW, `${JSON.stringify({ planHash: planHash(records.read('plan.md') ?? ''), verdict: verdict ?? null, ...(result.reason ? { reason: result.reason } : {}) }, null, 2)}\n`);
      return { ...result, ...(verdict ? { verdict } : {}), harness: type };
    };
    const out = await launch({ type, stage, ...(await modelFor(stage, worker, type)), prompt, withIdentity: false, name: stage });
    records.save(`${stage}.log`, logOf(out));
    const { usage } = out;
    const problem = providerOutage(type, out) ?? (out.code !== 0 ? `${type} exited ${out.code}` : out.error);
    const read = problem ? { reason: problem } : readVerdict(out.text, sha, stage);
    // an older plan's review must not stand as this one's (FD-024)
    records.save(`${stage}.md`, read.verdict ? `${out.text.trimEnd()}\n` : `Nobody reviewed this plan: ${read.reason}\n`);
    if (!read.verdict) return end(undefined, { outcome: 'pass', reason: `nobody reviewed the plan: ${read.reason} (see ${stage}.log)`, usage });
    if (read.outcome === 'pass') return end(read.verdict, { outcome: 'pass', usage });
    const sentBack = sinceFounder().some((s) => s.stage === stage && s.outcome === 'fail');
    if (sentBack) return end(read.verdict, { outcome: 'pass', reason: `the plan review still shows gaps after the planner's round (see ${stage}.md)`, usage });
    return end(read.verdict, { outcome: 'fail', ownCap: true, reason: 'the plan review shows gaps', log: report(out.text), usage });
  };

  const runStage = async (stage, worker, ctx, sha) => {
    if (stage === 'plan-review') return runPlanReview(worker, ctx, sha);
    // whether an app exists is a fact the runtime reads, not an agent's verdict (factory/stages/e2e.md)
    if (stage === 'e2e' && !ports.hasApp()) {
      records.save('e2e.md', `No runnable app exists under apps/ (no apps/<name>/package.json); the runtime recorded this without an agent.\n\nVERDICT: NO-APP ${sha}\n`);
      return { outcome: 'pass', verdict: 'NO-APP', reason: 'no app under apps/' };
    }
    if (stage === 'e2e' && !ports.hasSuite()) {
      records.save('e2e.md', `An app exists, but the e2e suite does not: tests/e2e/journeys/ holds no journey (T0-098 adds them). No journey ran, so nothing here shows that the app works. The runtime recorded this without an agent.\n\nVERDICT: NO-SUITE ${sha}\n`);
      return { outcome: 'pass', verdict: 'NO-SUITE', reason: 'an app exists, but no e2e suite yet' };
    }
    // whether a change needs a review (reviewReasons; founder decisions, factory/DECISIONS.md item 5) is a fact the
    // runtime reads from the changed files, so on any other change no agent is launched
    if (stage === 'review') {
      const files = await git.changedFiles();
      const reasons = reviewReasons({ sensitive: await ports.sensitiveModules(files), files, dependencies: await ports.dependencyUpdates(files) });
      records.save('review-reasons.md', reasons.length ? `${reasons.map((r) => `- ${r}`).join('\n')}\n` : 'The change needs no review.\n');
      if (!reasons.length) {
        records.save('review.md', `The change touches no money, sign-in, privacy or migration path, no ADR, no dependency update that needs a review and fewer than ${DEEP_FILES} files outside docs/, so no agent reviewed it; it merges on the gates, the test audit and its evidence (factory/DECISIONS.md item 5).\n\nVERDICT: SHALLOW ${sha}\n`);
        return { outcome: 'pass', verdict: 'SHALLOW', reason: 'the change needs no review' };
      }
      if (panels.review?.length) return runPanel(stage, worker, ctx, sha, panels.review);
    }
    // the first test audit is done twice, side by side; a later one has their reports and is done once (FD-016)
    if (stage === 'audit-tests' && panels['audit-tests']?.length && !judged(stage)) return runPanel(stage, worker, ctx, sha, panels['audit-tests']);
    if (stage === 'implement') {
      const saved = String(records.read(IMPLEMENT_START) ?? '').trim();
      ctx.startSha ??= isSha(saved) ? saved : sha;
      records.save(IMPLEMENT_START, `${ctx.startSha}\n`);
    }
    const since = stage === 'implement' ? ctx.startSha : sha;
    let type = chooseHarness({ worker });
    const inputs = await inputsFor(stage, ctx);
    const prompt = stagePrompt({ workerText: worker.text, stageText: stageText[stage], task, stageFile: `${stage}.md`, headSha: stage === 'plan' ? undefined : sha, inputs });
    const model = await modelFor(stage, worker, type);
    const handedOff = stage === 'implement' && ports.check && innerChecks > 0 ? await commitBeingChecked(sha) : undefined;
    if (handedOff) {
      const result = { outcome: 'pass', sha, reason: 'the attempt had committed before the run was cut off, so only its checks ran again', harness: type, ...(handedOff.usage ? { usage: handedOff.usage } : {}) };
      return endImplement(ctx, await checkInside({ worker, ctx, result, type, model }));
    }
    const canFallBack = REVIEWS.has(stage) && type !== FALLBACK_REVIEWER && harnesses[FALLBACK_REVIEWER];
    const tuned = canFallBack ? await modelFor(stage, worker, FALLBACK_REVIEWER, 'final') : undefined;
    const resume = sessionToResume(stage, type);
    let out = await launch({ type, stage, ...model, prompt, withIdentity: !READ_ONLY.has(stage), name: stage, ...(resume ? { resume } : {}) });
    let resumeFailed = false;
    if (resume && out.code !== 0 && out.usage?.sessionId !== resume && !providerOutage(type, out)) {
      records.save(`${stage}-resume.log`, logOf(out));
      resumeFailed = true;
      out = await launch({ type, stage, ...model, prompt, withIdentity: !READ_ONLY.has(stage), name: stage });
    }
    if (BUILDERS.has(stage) && builderSession === 'resume' && out.usage?.sessionId) {
      records.save(SESSION, `${JSON.stringify({ sessionId: out.usage.sessionId, stage }, null, 2)}\n`);
      lastSession = { id: out.usage.sessionId, resumed: Boolean(resume) && !resumeFailed, ...(resumeFailed ? { resumeFailed } : {}) };
    }
    records.save(`${stage}.log`, logOf(out));
    let fallback;
    const outage = providerOutage(type, out);
    if (outage) {
      if (!tuned) return { outcome: 'waiting', reason: `provider outage: ${type}: ${outage}`, harness: type, usage: out.usage, ...(stage === 'implement' ? { startSha: since } : {}) };
      fallback = { from: type, outage, effort: tuned.effort };
      type = FALLBACK_REVIEWER;
      out = await launch({ type, stage, ...tuned, prompt, withIdentity: false, name: `${stage}-fallback` });
      records.save(`${stage}-fallback.log`, logOf(out));
      const again = providerOutage(type, out);
      if (again) return { outcome: 'waiting', reason: `provider outage: ${fallback.from}: ${outage}; ${type}: ${again}`, harness: type, usage: out.usage, fallback };
    }
    const unanswered = out.code !== 0 ? `${type} exited ${out.code}${out.code === -1 && out.stderr ? `: ${out.stderr.trim().slice(-300)}` : ''}` : out.error;
    if (unanswered) return { outcome: 'waiting', reason: `machine problem: ${stage} gave no answer: ${unanswered} (see ${stage}${fallback ? '-fallback' : ''}.log)`, harness: type, usage: out.usage, ...(stage === 'implement' ? { startSha: since } : {}), ...(fallback ? { fallback } : {}) };
    const text = stage === 'plan' ? normalizePlan(out.text) : out.text;
    records.save(`${stage}.md`, text.endsWith('\n') ? text : `${text}\n`);
    let result = await orPause(() => outcomeOf(stage, ctx, { type, text, sha: since, usage: out.usage, diff: inputs[DIFF] }), { harness: type, usage: out.usage, ...(stage === 'implement' ? { startSha: since } : {}) });
    if (stage === 'implement' && result.outcome === 'pass' && ports.check && innerChecks > 0) result = await checkInside({ worker, ctx, result, type, model });
    if (stage === 'implement') return endImplement(ctx, result);
    return fallback ? { ...result, fallback } : result;
  };

  /** What implement ended with; an attempt that is over, not only paused, leaves the next one its own starting commit (FD-018). */
  const endImplement = (ctx, result) => {
    if (result.outcome !== 'waiting') {
      delete ctx.startSha;
      records.save(IMPLEMENT_START, '');
    }
    return result;
  };

  /** The commit a killed run was checking, with its cost, when the worktree still holds exactly that commit (FD-018). */
  const commitBeingChecked = async (sha) => {
    let saved;
    try {
      saved = JSON.parse(records.read(CHECKING) || 'null');
    } catch {
      saved = undefined;
    }
    return saved?.sha === sha && !(await git.status()).trim() ? saved : undefined;
  };

  /**
   * Runs verify's checks on implement's commit and, while they fail and rounds are left, sends the failure back to the
   * same builder session to fix (FD-003): a failure costs a fix inside the stage, not a return through verify. A pass
   * records the checked commit, so verify reuses the result for that commit. A check the machine could not finish
   * leaves the commit to verify; an implementer that commits nothing, leaves changes uncommitted or asks the founder
   * ends the stage with that outcome. The founder's answer lets the first attempt pass without a commit, never a fix.
   */
  const checkInside = async (work) => {
    const result = await checkRounds(work);
    records.save(CHECKING, '');
    return result;
  };

  const checkRounds = async ({ worker, ctx, result, type, model }) => {
    let current = result;
    const fixes = [];
    const done = (r) => (fixes.length ? { ...r, innerFixes: fixes } : r);
    let checksMs = 0;
    for (let round = 1; ; round += 1) {
      records.save(CHECKING, `${JSON.stringify({ sha: current.sha, usage: current.usage })}\n`);
      const started = Date.now();
      const checked = await orPause(() => ports.check(ctx));
      checksMs += Date.now() - started;
      current = { ...current, checksMs };
      // the checks may have merged main into the branch first, so the commit that passed is the one they name (FD-018)
      if (checked.outcome === 'pass') return done({ ...current, sha: checked.sha ?? current.sha, checked: { sha: checked.sha, gates: checked.gates } });
      if (checked.outcome !== 'fail' || round > innerChecks) return done(current);
      fixes.push(checked.reason);
      current = { ...current, sha: checked.sha ?? current.sha };
      const failure = `verify's checks on your commit ${current.sha}, run before you hand off (round ${round} of ${innerChecks}): ${checked.reason}\n\n${checked.log ?? ''}`;
      records.save(`implement-check-${round}.log`, `${failure}\n`);
      const inputs = { ...(await inputsFor('implement', ctx)), 'Why the run came back': failure };
      const prompt = stagePrompt({ workerText: worker.text, stageText: stageText.implement, task, stageFile: 'implement.md', headSha: current.sha, inputs });
      const resume = sessionToResume('implement', type);
      const out = await launch({ type, stage: 'implement', ...model, prompt, withIdentity: true, name: `implement-fix-${round}`, ...(resume ? { resume } : {}) });
      if (builderSession === 'resume' && out.usage?.sessionId) {
        records.save(SESSION, `${JSON.stringify({ sessionId: out.usage.sessionId, stage: 'implement' }, null, 2)}\n`);
        lastSession = { id: out.usage.sessionId, resumed: Boolean(resume) };
      }
      records.save(`implement-fix-${round}.log`, logOf(out));
      const usage = addUsage(current.usage, out.usage);
      if (out.code !== 0 || out.error) return done({ ...current, usage });
      records.save('implement.md', out.text.endsWith('\n') ? out.text : `${out.text}\n`);
      const next = await orPause(() => outcomeOf('implement', { ...ctx, answerUsed: true, history: [...ctx.history, { stage: 'implement' }] }, { type, text: out.text, sha: current.sha, usage }), { harness: type, startSha: current.sha });
      if (next.outcome !== 'pass') return done({ ...next, usage, checksMs, ...(next.outcome === 'fail' ? { answerUsed: true } : {}) });
      current = { ...next, usage };
    }
  };

  const agent = async (stage, workerName, ctx) => {
    if (stage === 'implement' && ctx.lastFailure?.kind === 'behind') return { outcome: 'pass', reason: 'the branch was updated from main' };
    if (!READ_ONLY.has(stage)) return attempt(stage, workerName, ctx);
    return onMain(
      () => attempt(stage, workerName, ctx),
      (why, done) => (['waiting', 'error'].includes(done?.outcome) ? done : machineProblem(why, done && { harness: done.harness, usage: done.usage })),
    );
  };

  const attempt = async (stage, workerName, ctx) => {
    const before = READ_ONLY.has(stage) ? await snapshot() : undefined;
    const sha = before?.head ?? (await git.head());
    if (!isSha(sha)) return worktreeGone();
    lastSession = undefined;
    const { toGrade, ...staged } = await runStage(stage, workers[workerName], ctx, sha);
    const result = lastSession ? { ...staged, session: lastSession } : staged;
    if (before) {
      const now = await orPause(snapshot, { harness: result.harness, usage: result.usage });
      if (now.outcome) return { ...now, reason: `${now.reason}; whether ${stage} changed the worktree is not known, so look at git status there before you resume` };
      if (!isSha(now.head)) return worktreeGone({ harness: result.harness, usage: result.usage });
      const touched = changeSince(before, now);
      if (touched) return { outcome: 'error', reason: `${stage}: ${touched}`, harness: result.harness, usage: result.usage };
    }
    if (result.verdict) verdicts[stage] = result.verdict;
    // SHALLOW is no review: its commit must not read as the last reviewed one (FD-017)
    if (result.verdict && result.verdict !== 'SHALLOW' && EARLIER[stage]) records.save(earlierFile(stage, judged(stage) + 1), records.read(`${stage}.md`));
    const graded = toGrade ? await grade(toGrade[0], toGrade[1]) : undefined;
    if (graded?.changedWorktree) return { outcome: 'error', reason: `the ${toGrade[0]} grader after ${stage}: ${graded.changedWorktree}`, harness: result.harness, usage: result.usage };
    if (graded?.unchecked) return { outcome: 'waiting', reason: `machine problem: the ${toGrade[0]} grader after ${stage}: ${graded.unchecked.replace(/^machine problem: /, '')}, so look at git status there before you resume`, harness: result.harness, usage: result.usage };
    return result;
  };

  return { agent, grade, verdicts };
}
