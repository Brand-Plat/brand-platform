// One agent stage of a factory run (factory/DECISIONS.md item 5): what an agent is given, how it is launched, and
// how its result becomes an outcome. git, the agent launcher and the run record are ports, so the same code runs
// real harnesses in tools/factory/run.mjs and stubs in tests/factory/runtime.test.mjs.
import { BUILDERS, chooseHarness, CHECK_STAGES, DEEP_FILES, diffInput, FALLBACK_REVIEWER, founderQuestion, isDeep, normalizePlan, providerOutage, READ_ONLY, readLabel, readPlan, readVerdict, reviewChecklist, SCORE, scorerPrompt, stageModel, stagePrompt, taskStage } from './harness.mjs';
import { isSha, machineProblem, worktreeGone } from './stages.mjs';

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

/** What a stage's log keeps of a launch: its exit code and errors and, when it failed, the end of its output. */
const logOf = (out) => `exit ${out.code}\n${out.stderr ?? ''}${out.stdout ? `\n${out.stdout}` : ''}`;

const lines = (text) => String(text).split(/\r?\n/).map((l) => l.trimEnd()).filter(Boolean);

const REVIEWS = new Set(['review']);

/** What the founder is asked when implement made no commit: what it was given, and what the run needs decided. */
export function noCommitQuestion(ctx) {
  const why = ctx.lastFailure ? ` The run came back from ${ctx.lastFailure.stage}: ${ctx.lastFailure.reason ?? 'no reason recorded'}.` : '';
  const what = ctx.history.some((h) => h.stage === 'implement') || ctx.lastFailure ? 'implement made no new commit on a return' : 'implement made no commit';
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

// the founder's answers to an implementer's NEEDS FOUNDER (pnpm factory revise): [{ question, note, at, used }]
const ANSWERS = 'founder-answers.json';
// the head before an implement attempt, on disk while it runs: a run killed outright keeps the commits the attempt made
const IMPLEMENT_START = 'implement-start.txt';
// the builder's Claude Code session, which plan and implement continue when x-local.builderSession is resume (T0-151)
const SESSION = 'builder-session.json';

const MAIN_SKILLS = "For this stage every skill folder in the worktree (.claude/skills, .agents/skills, and any below another folder) holds main's skills, so you work by main's rules; git status shows those files as changed, which is not part of the change. Read a skill as the branch has it with `git show HEAD:<path>`. A gate that reads the skills may give a different result here than in verify; verify.json is the record of the gates.";

const CHECKLIST_INTRO = (stage) => `The questions of the review-enforced rules for stage ${stage} and earlier (docs/process/rule-register.yaml; gates already proved the rest). Answer each question whose area the diff touches; list the others in one line as not touched.`;

/**
 * The agent port for runTask, and the grader. `ports`:
 * - git: { head(), status(), digest(), diff(), changedFiles() }: status lists every untracked file; digest is a
 *   hash of the content of every changed and untracked file
 * - launch({ type, stage, model, prompt, withIdentity, name, effort }) => { code, stderr, stdout, text, error, usage }:
 *   runs one headless agent; `text` is its final message, `error` why that could not be read
 * - records: { read(name), save(name, text) } for the run record directory
 * - hasApp(), sensitiveModules(files), recorded(stage): the last recorded step of a stage from an earlier invocation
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

  const snapshot = async () => ({ head: await git.head(), status: await git.status(), digest: await git.digest() });
  const changeSince = (a, b) => worktreeChange({ before: a.head, after: b.head, statusBefore: a.status, statusAfter: b.status, digestBefore: a.digest, digestAfter: b.digest });

  const tiers = models?.tiers ?? {};

  // a read-only stage, and the grade that follows it, work by main's skills, never the ones the branch changed. A
  // stage and its grade nest; two stages or grades never run at once, which the depth count relies on
  let onMainDepth = 0;
  const onMain = async (work, refused) => {
    if (onMainDepth) return work();
    const why = ports.instructions.useMain();
    if (why) return refused(why);
    onMainDepth += 1;
    try {
      return await work();
    } finally {
      onMainDepth -= 1;
      ports.instructions.restore();
    }
  };

  /**
   * Grades a stage or the whole run with a scorer, a quick-tier Claude Code session where one is configured.
   * Advisory: a grade never changes an outcome; it is the factory's eval record in scores.json. A grader that
   * changes the worktree is recorded as such.
   */
  const grade = async (scorerName, material) => {
    const scorer = scorers[scorerName];
    if (!scorer) return undefined;
    const type = harnesses['claude-code'] ? 'claude-code' : builderType;
    const entry = { scorer: scorerName, harness: type, at: ports.now() };
    return onMain(
      () => gradeOn(scorer, material, type, entry),
      (why) => saveGrade({ ...entry, error: why }),
    );
  };

  const gradeOn = async (scorer, material, type, entry) => {
    const scorerName = entry.scorer;
    const before = await snapshot();
    try {
      const out = await launch({ type, stage: SCORE, ...(type === 'claude-code' ? { model: tiers.quick, effort: 'high' } : {}), prompt: scorerPrompt({ scorer, material: { ...material, 'The skills in the worktree': MAIN_SKILLS } }), name: `score-${scorerName}` });
      entry.usage = out.usage;
      if (out.code !== 0) entry.error = `${type} exited ${out.code}`;
      else if (out.error) entry.error = out.error;
      else Object.assign(entry, readLabel(out.text, scorer));
    } catch (e) {
      entry.error = e.message;
    }
    const after = await snapshot();
    // a worktree that is gone was not changed by the grader; the next stage pauses the run
    const touched = isSha(after.head) ? changeSince(before, after) : undefined;
    if (touched) entry.error = entry.changedWorktree = `the grader changed the worktree: ${touched}`;
    return saveGrade(entry);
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

  /** The builder session a plan or implement launch continues, or undefined: a judge or grader never gets one. */
  const sessionToResume = (stage, type) => {
    if (builderSession !== 'resume' || !BUILDERS.has(stage) || type !== 'claude-code') return undefined;
    try {
      return JSON.parse(records.read(SESSION) ?? 'null')?.sessionId || undefined;
    } catch {
      return undefined;
    }
  };

  const inputsFor = async (stage, ctx) => {
    const inputs = {};
    if (stage !== 'plan') inputs['The approved plan'] = records.read('plan.md') ?? '';
    if (ctx.lastFailure && ['plan', 'implement'].includes(stage)) inputs['Why the run came back'] = `${ctx.lastFailure.stage}: ${ctx.lastFailure.reason ?? ''}\n\n${ctx.lastFailure.log ?? ''}`;
    // the builder and the planner see what earlier attempts did; the judges do not, so they stay independent
    const progress = records.read('progress.md');
    if (['plan', 'implement'].includes(stage) && progress) inputs['The run so far'] = progress;
    const answered = answers();
    if (stage === 'implement' && answered.length) inputs["The founder's answers"] = answered.map((a) => `- You asked: ${a.question}\n  The founder: ${a.note}`).join('\n');
    if (CHECK_STAGES.has(stage)) {
      // the founder's own words only: the question is the builder's reasoning, which no judge is given
      if (answered.length) inputs["The founder's decisions on this change"] = answered.map((a) => `- ${a.note}`).join('\n');
      inputs['verify.json'] = records.read('verify.json') ?? '';
      inputs['The diff against main'] = diffInput(await git.diff());
    }
    if (READ_ONLY.has(stage)) inputs['The skills in the worktree'] = MAIN_SKILLS;
    if (stage === 'review') {
      inputs['audit-tests.md'] = records.read('audit-tests.md') ?? '';
      // e2e runs before review (FD-005), so the reviewers read how the change behaved in the running app
      inputs['e2e.md'] = records.read('e2e.md') ?? '';
      inputs['Review checklist'] = `${CHECKLIST_INTRO(taskStage(task))}\n\n${reviewChecklist(register, taskStage(task))}`;
    }
    return inputs;
  };

  /** The model and effort for a stage on a harness: a tier applies to Claude Code only; any other harness runs its worker's model. */
  const modelFor = async (stage, worker, type, fallbackTier) => {
    const workerModel = type === worker.harness.type ? worker.harness.model : undefined;
    const tier = type === 'claude-code' ? (models?.stages?.[stage] ?? fallbackTier) : undefined;
    if (!tier) return { model: workerModel };
    const files = await git.changedFiles();
    return stageModel({ tier, tiers, deep: isDeep({ sensitive: await ports.sensitiveModules(files), files }), workerModel });
  };

  /** What the stage's final message means for the run. */
  const outcomeOf = async (stage, ctx, { type, text, sha, usage }) => {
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
      // what it committed before asking still counts when the run resumes
      if (question) return { outcome: 'waiting', reason: `founder_answer: ${question}`, harness: type, usage, startSha: sha };
      const after = await git.head();
      if (!isSha(after)) return worktreeGone({ harness: type, usage, startSha: sha });
      const dirty = (await git.status()).trimEnd(); // trimEnd: porcelain's leading space is part of the status
      // a first attempt or a return that commits nothing changed nothing; running every check again is not progress
      const settled = answers();
      const ruled = settled.some((a) => !a.used) && (await git.changedFiles()).length > 0;
      // an implementer that changes nothing cannot or will not fix what it was given: the founder decides, the run
      // waits (FD-003; runs T0-125 and T0-133 stopped here for want of a next step)
      if (after === sha && !ruled) return { outcome: 'waiting', reason: `founder_answer: ${noCommitQuestion(ctx)}`, harness: type, usage, startSha: sha };
      if (dirty) return { outcome: 'fail', reason: `uncommitted changes remain:\n${dirty}`, harness: type, usage };
      if (settled.length) records.save(ANSWERS, `${JSON.stringify(settled.map((a) => ({ ...a, used: true })), null, 2)}\n`);
      return { outcome: 'pass', sha: after, ...(after === sha ? { reason: "nothing to change after the founder's answer" } : {}), harness: type, usage };
    }
    const v = readVerdict(text, sha, stage);
    // an answer with no verdict for this commit judged nothing, so there is nothing for the implementer to fix
    if (!v.verdict) return { outcome: 'waiting', reason: `machine problem: ${stage} gave no verdict: ${v.reason}`, harness: type, usage };
    const toGrade = stage === 'review' ? ['review-quality', { 'The review': text, 'The diff against main': diffInput(await git.diff()) }] : undefined;
    // a failed judgement's findings are what the implementer must fix
    return { ...v, ...(v.outcome === 'fail' ? { log: text.slice(-8000) } : {}), harness: type, usage, toGrade };
  };

  /**
   * A review by a panel (FD-004): each member is a fresh session on its own harness and model, given the same prompt and
   * never another member's review, all at once. Any CHANGES REQUESTED fails the review; it passes when every member that
   * answered approved. A member that could not answer (outage, crash, missing program) is recorded and left out; with no
   * answer at all the run waits. review.md holds every member's review and the panel's VERDICT line.
   */
  const runPanel = async (stage, worker, ctx, sha, panel) => {
    const prompt = stagePrompt({ workerText: worker.text, stageText: stageText[stage], task, stageFile: `${stage}.md`, headSha: sha, inputs: await inputsFor(stage, ctx) });
    const members = await Promise.all(panel.map(async (member, i) => {
      const n = i + 1;
      const type = member.harness;
      if (!harnesses[type]) return { n, type, problem: `no harness ${type} in x-local.harnesses` };
      const tier = member.model && !['quick', 'final'].includes(member.model) ? { model: member.model } : await modelFor(stage, worker, type, member.model ?? 'final');
      // a member's own effort wins over its tier's
      const model = member.effort ? { ...tier, effort: member.effort } : tier;
      const out = await launch({ type, stage, ...model, prompt, withIdentity: false, name: `${stage}-${n}` });
      records.save(`${stage}-${n}.log`, logOf(out));
      const problem = providerOutage(type, out) ?? (out.code !== 0 ? `${type} exited ${out.code}` : out.error);
      if (problem) return { n, type, model: model.model, problem, usage: out.usage };
      records.save(`${stage}-${n}.md`, out.text.endsWith('\n') ? out.text : `${out.text}\n`);
      return { n, type, model: model.model, text: out.text, usage: out.usage, ...readVerdict(out.text, sha, stage) };
    }));
    const usage = members.reduce((u, m) => addUsage(u, m.usage), undefined);
    const answered = members.filter((m) => m.verdict);
    const label = (m) => `reviewer ${m.n} (${m.type}${m.model ? `, ${m.model}` : ''})`;
    const missing = members.filter((m) => !m.verdict).map((m) => `${label(m)}: ${m.problem ?? m.reason}`);
    if (!answered.length) return { outcome: 'waiting', reason: `machine problem: no ${stage} panel member gave a verdict: ${missing.join('; ')}`, harness: members[0]?.type, usage };
    const failed = answered.filter((m) => m.outcome === 'fail');
    const verdict = failed.length ? 'CHANGES REQUESTED' : 'APPROVE';
    const text = [...answered.map((m) => `## ${label(m)}: ${m.verdict}\n\n${m.text.trim()}`), ...(missing.length ? [`## Not answered\n\n${missing.map((x) => `- ${x}`).join('\n')}`] : []), `VERDICT: ${verdict} ${sha}`].join('\n\n');
    records.save(`${stage}.md`, `${text}\n`);
    // the provider the pull request names as its reviewer: one that is not the builder's, when a member gave one
    const builderProvider = harnesses[builderType]?.provider;
    const named = answered.find((m) => harnesses[m.type]?.provider !== builderProvider) ?? answered[0];
    const toGrade = ['review-quality', { 'The review': text, 'The diff against main': diffInput(await git.diff()) }];
    return { outcome: failed.length ? 'fail' : 'pass', verdict, harness: named.type, usage, toGrade, panel: members.map((m) => ({ n: m.n, harness: m.type, model: m.model, verdict: m.verdict ?? null, ...(m.verdict ? {} : { problem: m.problem ?? m.reason }) })), ...(failed.length ? { log: failed.map((m) => `${label(m)}:\n${m.text.slice(-6000)}`).join('\n\n') } : {}) };
  };

  const runStage = async (stage, worker, ctx, sha) => {
    // whether an app exists is a fact the runtime reads, not an agent's verdict (factory/stages/e2e.md)
    if (stage === 'e2e' && !ports.hasApp()) {
      records.save('e2e.md', `No runnable app exists under apps/ (no apps/<name>/package.json); the runtime recorded this without an agent.\n\nVERDICT: NO-APP ${sha}\n`);
      return { outcome: 'pass', verdict: 'NO-APP', reason: 'no app under apps/' };
    }
    // only a deep change is reviewed (founder decision, 2026-12-18, factory/DECISIONS.md item 8): whether it is deep is
    // a fact the runtime reads from the changed files, so on any other change no agent is launched
    if (stage === 'review') {
      const files = await git.changedFiles();
      if (!isDeep({ sensitive: await ports.sensitiveModules(files), files })) {
        records.save('review.md', `The change touches no money, sign-in, privacy or migration path and fewer than ${DEEP_FILES} files outside docs/, so it is not deep and no agent reviewed it; it merges on the gates, the test audit and its evidence (factory/DECISIONS.md item 8).\n\nVERDICT: SHALLOW ${sha}\n`);
        return { outcome: 'pass', verdict: 'SHALLOW', reason: 'not a deep change: no review' };
      }
      if (panels.review?.length) return runPanel(stage, worker, ctx, sha, panels.review);
    }
    // an implement attempt that is interrupted at any point resumes measured from the head before it, keeping its commits
    if (stage === 'implement') {
      const saved = String(records.read(IMPLEMENT_START) ?? '').trim();
      ctx.startSha ??= isSha(saved) ? saved : sha;
      records.save(IMPLEMENT_START, `${ctx.startSha}\n`);
    }
    const since = stage === 'implement' ? ctx.startSha : sha;
    let type = chooseHarness({ worker });
    const prompt = stagePrompt({ workerText: worker.text, stageText: stageText[stage], task, stageFile: `${stage}.md`, headSha: stage === 'plan' ? undefined : sha, inputs: await inputsFor(stage, ctx) });
    const model = await modelFor(stage, worker, type);
    const resume = sessionToResume(stage, type);
    let out = await launch({ type, stage, ...model, prompt, withIdentity: !READ_ONLY.has(stage), name: stage, ...(resume ? { resume } : {}) });
    let resumeFailed = false;
    // a resume that failed without reporting the session it was asked for ran no session (one that is gone, say): the
    // stage starts a fresh one. A resumed session that ran and failed (a cap, a crash) is not launched again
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
    // a provider that cannot serve the run is an outage, not a judgement: a review goes on in a fresh Claude Code
    // session, given the same prompt and never the other review; anything else pauses until the provider is back
    let fallback;
    const outage = providerOutage(type, out);
    if (outage) {
      // an implementer that committed before the outage keeps that commit: the resumed attempt is measured from here
      if (!REVIEWS.has(stage) || type === FALLBACK_REVIEWER || !harnesses[FALLBACK_REVIEWER]) return { outcome: 'waiting', reason: `provider outage: ${type}: ${outage}`, harness: type, usage: out.usage, ...(stage === 'implement' ? { startSha: since } : {}) };
      // the stage's own tier, or the final model, so money code is not reviewed on a weaker default
      const tuned = await modelFor(stage, worker, FALLBACK_REVIEWER, 'final');
      fallback = { from: type, outage, effort: tuned.effort };
      type = FALLBACK_REVIEWER;
      out = await launch({ type, stage, ...tuned, prompt, withIdentity: false, name: `${stage}-fallback` });
      records.save(`${stage}-fallback.log`, logOf(out));
      const again = providerOutage(type, out);
      if (again) return { outcome: 'waiting', reason: `provider outage: ${fallback.from}: ${outage}; ${type}: ${again}`, harness: type, usage: out.usage, fallback };
    }
    // an agent that ended without an answer (it crashed, never started, or hit a cap) judged and built nothing: that
    // is not the change's failure, and the implementer cannot fix it
    const unanswered = out.code !== 0 ? `${type} exited ${out.code}${out.code === -1 && out.stderr ? `: ${out.stderr.trim().slice(-300)}` : ''}` : out.error;
    if (unanswered) return { outcome: 'waiting', reason: `machine problem: ${stage} gave no answer: ${unanswered} (see ${stage}${fallback ? '-fallback' : ''}.log)`, harness: type, usage: out.usage, ...(stage === 'implement' ? { startSha: since } : {}), ...(fallback ? { fallback } : {}) };
    const text = stage === 'plan' ? normalizePlan(out.text) : out.text;
    records.save(`${stage}.md`, text.endsWith('\n') ? text : `${text}\n`);
    let result = await outcomeOf(stage, ctx, { type, text, sha: since, usage: out.usage });
    if (stage === 'implement' && result.outcome === 'pass' && ports.check && innerChecks > 0) result = await checkInside({ worker, ctx, result, type, model });
    if (stage === 'implement' && result.outcome !== 'waiting') {
      delete ctx.startSha;
      records.save(IMPLEMENT_START, '');
    }
    return fallback ? { ...result, fallback } : result;
  };

  /**
   * Runs verify's checks on implement's commit and, while they fail and rounds are left, sends the failure back to the
   * same builder session to fix (FD-003): a failure costs a fix inside the stage, not a return through verify. A pass
   * records the checked commit, so verify reuses the result for that commit. A check the machine could not finish
   * leaves the commit to verify; an implementer that commits nothing, leaves changes uncommitted or asks the founder
   * ends the stage with that outcome.
   */
  const checkInside = async ({ worker, ctx, result, type, model }) => {
    let current = result;
    const fixes = [];
    const done = (r) => (fixes.length ? { ...r, innerFixes: fixes } : r);
    for (let round = 1; ; round += 1) {
      const checked = await ports.check(ctx);
      if (checked.outcome === 'pass') return done({ ...current, checked: { sha: checked.sha, gates: checked.gates } });
      if (checked.outcome !== 'fail' || round > innerChecks) return done(current);
      fixes.push(checked.reason);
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
      // a launch that gave no answer fixed nothing: verify runs the checks again and the run returns as before
      if (out.code !== 0 || out.error) return done({ ...current, usage });
      records.save('implement.md', out.text.endsWith('\n') ? out.text : `${out.text}\n`);
      const next = await outcomeOf('implement', { ...ctx, history: [...ctx.history, { stage: 'implement' }] }, { type, text: out.text, sha: current.sha, usage });
      if (next.outcome !== 'pass') return done({ ...next, usage });
      current = { ...next, usage };
    }
  };

  /** runTask's agent port. A stage that may not change the worktree has its result refused if it did, on every path. */
  const agent = async (stage, workerName, ctx) => {
    // after GitHub merged main into the branch there is nothing to implement; the new head goes through verify
    if (stage === 'implement' && ctx.lastFailure?.kind === 'behind') return { outcome: 'pass', reason: 'the branch was updated from main' };
    // the implementer edits the branch, so it works in the branch as it is
    if (!READ_ONLY.has(stage)) return attempt(stage, workerName, ctx);
    return onMain(() => attempt(stage, workerName, ctx), machineProblem);
  };

  const attempt = async (stage, workerName, ctx) => {
    const before = READ_ONLY.has(stage) ? await snapshot() : undefined;
    const sha = before?.head ?? (await git.head());
    if (!isSha(sha)) return worktreeGone();
    lastSession = undefined;
    const { toGrade, ...staged } = await runStage(stage, workers[workerName], ctx, sha);
    const result = lastSession ? { ...staged, session: lastSession } : staged;
    if (before) {
      const now = await snapshot();
      if (!isSha(now.head)) return worktreeGone({ harness: result.harness, usage: result.usage });
      const touched = changeSince(before, now);
      if (touched) return { outcome: 'error', reason: `${stage}: ${touched}`, harness: result.harness, usage: result.usage };
    }
    if (result.verdict) verdicts[stage] = result.verdict;
    // graded after the stage's own check, so a grader's edit is blamed on the grader, not the stage. The grade never
    // changes the outcome, but a changed worktree stops the run, as it does after a judge
    const graded = toGrade ? await grade(toGrade[0], toGrade[1]) : undefined;
    if (graded?.changedWorktree) return { outcome: 'error', reason: `the ${toGrade[0]} grader after ${stage}: ${graded.changedWorktree}`, harness: result.harness, usage: result.usage };
    return result;
  };

  return { agent, grade, verdicts };
}
