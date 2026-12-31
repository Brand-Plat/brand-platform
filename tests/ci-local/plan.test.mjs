// tools/ci-local/plan.mjs (FD-004): the local mirror plans every job of the real ci.yml, and refuses what it cannot mirror
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { evaluate, planDependent, planJobs, pullRequestContext, substitute } from '../../tools/ci-local/plan.mjs';
import { jobArgs } from '../../tools/ci-local/run.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');
const REPO = { packageJson: JSON.parse(read('package.json')), files: { '.python-version': read('.python-version') } };
const CONTEXT = pullRequestContext({ workflow: 'CI', base: 'main', head: 'feat/fd-004-x', title: 'feat(x): y', body: 'Why.\n\nTask: FD-004\n', baseSha: 'abc123' });
const decode = (script) => [...script.matchAll(/printf %s ([A-Za-z0-9+/=]+) \| base64 -d/g)].map((m) => Buffer.from(m[1], 'base64').toString('utf8'));

describe('ci-local plan', () => {
  it('evaluates the expressions CI uses, and refuses one it does not know', () => {
    assert.equal(evaluate("github.base_ref == 'main' && github.event.pull_request.base.sha || ''", CONTEXT), 'abc123');
    assert.equal(evaluate("github.base_ref == 'release' && github.event.pull_request.base.sha || ''", { ...CONTEXT, 'github.base_ref': 'main' }), '');
    assert.equal(evaluate("github.event_name == 'pull_request'", CONTEXT), true);
    assert.equal(evaluate('always()', CONTEXT), true);
    assert.equal(evaluate('toJSON(needs)', { needs: { a: { result: 'success' } } }), '{\n  "a": {\n    "result": "success"\n  }\n}');
    assert.equal(substitute('ci-${{ github.workflow }}-${{ github.ref }}', CONTEXT), 'ci-CI-refs/pull/local/merge');
    assert.throws(() => evaluate('github.event.pull_request.number', CONTEXT), /does not know `github\.event\.pull_request\.number`/);
    assert.throws(() => evaluate("contains(github.head_ref, 'x')", CONTEXT), /does not know the function contains/);
  });

  it('plans every job of .github/workflows/ci.yml, so a new action or expression there fails this test first', () => {
    const workflow = YAML.parse(read('.github/workflows/ci.yml'));
    const jobs = planJobs(workflow, CONTEXT, REPO);
    assert.deepEqual(jobs.map((j) => j.id), Object.keys(workflow.jobs));
    for (const job of jobs.filter((j) => !j.needs.length)) {
      assert.ok(job.script, `${job.id} runs on a pull request`);
      assert.match(job.script, /merge -q --no-ff --no-edit refs\/ci-local\/head/, `${job.id} tests the merge commit, as GitHub does`);
      const runs = decode(job.script);
      for (const step of workflow.jobs[job.id].steps.filter((s) => s.run)) {
        assert.ok(runs.some((r) => r === substitute(step.run, CONTEXT)), `${job.id}: the step "${step.name}" runs as written`);
      }
    }
    assert.equal(jobs.find((j) => j.id === 'sql-gate').services[0].image, 'postgres:17');
    assert.equal(jobs.find((j) => j.id === 'sql-gate').services[0].health, 'pg_isready -U postgres');
  });

  it('runs on no push to main only while the ruleset lets nothing reach main but the merge queue (FD-015)', () => {
    const tested = (on, { enforcement, bypass_actors: bypass, conditions: { ref_name: ref }, rules }) => {
      const rule = (type) => rules.find((r) => r.type === type)?.parameters;
      const guarded = 'merge_group' in on && enforcement === 'active' && bypass.length === 0
        && ref.include.includes('~DEFAULT_BRANCH') && ref.exclude.length === 0
        && rule('merge_queue')?.grouping_strategy === 'ALLGREEN'
        && Boolean(rule('required_status_checks')?.required_status_checks.some((c) => c.context === 'gates'));
      return guarded || Boolean(on.push?.branches?.includes('main'));
    };
    const { on } = YAML.parse(read('.github/workflows/ci.yml'));
    const ruleset = JSON.parse(read('.github/rulesets/main.json'));
    assert.ok(tested(on, ruleset), 'a push to main needs its own CI run again');

    const without = (type) => ({ rules: ruleset.rules.filter((r) => r.type !== type) });
    const refs = (include, exclude) => ({ conditions: { ref_name: { include, exclude } } });
    const weaker = {
      'not enforced': { enforcement: 'evaluate' },
      'a bypass': { bypass_actors: [{ actor_id: 5 }] },
      'no queue': without('merge_queue'),
      'no required check': without('required_status_checks'),
      'another branch only': refs(['refs/heads/release'], []),
      'main left out': refs(['~DEFAULT_BRANCH'], ['refs/heads/main']),
    };
    const queued = { merge_group: null };
    for (const [name, change] of Object.entries(weaker)) {
      assert.equal(tested(queued, { ...ruleset, ...change }), false, name);
      assert.equal(tested({ ...queued, push: { branches: ['release'] } }, { ...ruleset, ...change }), false, `${name}, and a push run for another branch`);
      assert.equal(tested({ ...queued, push: { branches: ['main'] } }, { ...ruleset, ...change }), true, `${name}, but main has its push run`);
    }
  });

  it('the gates job sees the results of the jobs it needs, and runs when one failed', () => {
    const workflow = YAML.parse(read('.github/workflows/ci.yml'));
    const gates = planJobs(workflow, CONTEXT, REPO).find((j) => j.id === 'gates');
    const results = Object.fromEntries(gates.needs.map((n) => [n, 'success']));
    results['sql-gate'] = 'failure';
    const script = planDependent(gates, CONTEXT, results, REPO);
    assert.ok(decode(script).some((v) => v.includes('"sql-gate": {\n    "result": "failure"')), 'NEEDS carries each result');
  });

  it('TM-037: only harness-gate gets the Docker socket, whatever a step of another job says', () => {
    const socketJobs = (toolsGateStep) => {
      const workflow = YAML.parse(read('.github/workflows/ci.yml'));
      if (toolsGateStep) workflow.jobs['tools-gate'].steps.push({ run: toolsGateStep });
      return planJobs(workflow, CONTEXT, REPO)
        .filter((job) => jobArgs({ name: 'n', gitDir: '/g', dir: '/d', image: 'img', job }, () => '0').join(' ').includes('docker.sock'))
        .map((job) => job.id);
    };

    for (const step of [undefined, 'echo pnpm test:int', 'pnpm test # pnpm test:int', 'pnpm test:int']) {
      assert.deepEqual(socketJobs(step), ['harness-gate'], step);
    }
  });

  it('TM-037: harness-gate asks for Docker only with a step that is the test:int command and nothing else', () => {
    const asks = (run) => planJobs({ jobs: { 'harness-gate': { steps: [{ run }] } } }, CONTEXT, REPO)[0].docker;

    for (const run of ['pnpm test:int', 'pnpm test:int\n', 'pnpm test:int -- inventory']) assert.equal(asks(run), true, run);
    for (const run of ['pnpm test', 'pnpm test:integrity', 'echo pnpm test:int', 'pnpm test # pnpm test:int', 'pnpm test:int; id', 'pnpm test:int -- $(id)', 'cat <<X\npnpm test:int\nX']) {
      assert.equal(asks(run), false, run);
    }
  });

  for (const needs of [undefined, 'workspace-gate']) {
    it(`TM-037: refuses a step it cannot run before it gives Docker to a job that needs ${needs ?? 'no other'}`, () => {
      const plan = (step) => planJobs({ jobs: { 'harness-gate': { needs, steps: [step] } } }, CONTEXT, REPO);
      const run = 'pnpm test:int';

      assert.equal(plan({ run })[0].docker, true);
      assert.throws(() => plan({ uses: 'pnpm/action-setup@v6', run }), /either uses: or run:/);
      assert.throws(() => plan({ name: 'nothing' }), /either uses: or run:/);
      assert.throws(() => plan({ run, if: 'false' }), /if: or shell:/);
      assert.throws(() => plan({ run, shell: 'sh' }), /if: or shell:/);
      assert.throws(() => plan({ run, 'continue-on-error': true }), /step key continue-on-error/);
    });
  }

  for (const needs of [undefined, 'workspace-gate']) {
    it(`TM-037: the step is compared as Bash gets it, in a job that needs ${needs ?? 'no other'}`, () => {
      const getsSocket = (run) => {
        const [job] = planJobs({ jobs: { 'harness-gate': { needs, steps: [{ run }] } } }, CONTEXT, REPO);
        return jobArgs({ name: 'n', gitDir: '/g', dir: '/d', image: 'img', job }, () => '0').join(' ').includes('docker.sock');
      };

      for (const run of ['pnpm test:int', 'pnpm test:int\n']) assert.equal(getsSocket(run), true, JSON.stringify(run));
      for (const run of ['\u00a0pnpm test:int', 'pnpm test:int\u00a0', 'pnpm test:int\n\n']) assert.equal(getsSocket(run), false, JSON.stringify(run));
    });
  }

  it('refuses an action, a step condition or a job key it cannot mirror', () => {
    const job = (steps, extra = {}) => ({ jobs: { a: { 'runs-on': 'ubuntu-latest', steps, ...extra } } });
    assert.throws(() => planJobs(job([{ uses: 'actions/cache@v4' }]), CONTEXT, REPO), /does not know the action actions\/cache@v4/);
    assert.throws(() => planJobs(job([{ run: 'x', if: 'failure()' }]), CONTEXT, REPO), /if: or shell:/);
    assert.throws(() => planJobs(job([{ run: 'x' }], { strategy: {} }), CONTEXT, REPO), /job key strategy/);
  });

  it('checks out as deep as fetch-depth asks: the merge commit alone by default, full history for 0', () => {
    const script = (withs) => planJobs({ jobs: { a: { steps: [{ uses: 'actions/checkout@v6', ...(withs ? { with: withs } : {}) }] } } }, CONTEXT, REPO)[0].script;
    assert.match(script(), /git clone -q --no-tags --depth=1 /);
    assert.match(script({ 'fetch-depth': 2 }), /--depth=2 /);
    assert.doesNotMatch(script({ 'fetch-depth': 0 }), /git clone/);
    assert.match(script({ 'fetch-depth': 0 }), /merge_into "\$GITHUB_WORKSPACE"/);
    assert.throws(() => script({ 'fetch-depth': 'all' }), /cannot read fetch-depth all/);
  });

  it("fetches the commit under test from its own ref, and says so when it is gone rather than calling it a conflict", () => {
    const steps = { jobs: { a: { steps: [{ uses: 'actions/checkout@v6', with: { 'fetch-depth': 0 } }] } } };
    const script = planJobs(steps, { ...CONTEXT, __ref: 'refs/ci-local/abc123' }, REPO)[0].script;
    assert.match(script, /'\+refs\/ci-local\/abc123:refs\/ci-local\/head'/);
    assert.match(script, /could not fetch refs\/ci-local\/abc123/);
    assert.match(planJobs(steps, CONTEXT, REPO)[0].script, /'\+refs\/ci-local\/head:refs\/ci-local\/head'/);
  });

  it('checks the image has the versions the workflow asks for', () => {
    const [plan] = planJobs({ jobs: { a: { steps: [{ uses: 'actions/setup-python@v7', with: { 'python-version': '3.12' } }, { uses: 'actions/setup-node@v7', with: { 'node-version-file': 'package.json' } }] } } }, CONTEXT, REPO);
    assert.match(plan.script, /\[ "\$have" = "3\.12" \]/);
    assert.match(plan.script, new RegExp(`\\[ "\\$have" = "${REPO.packageJson.devEngines.runtime.version.replaceAll('.', '\\.')}" \\]`));
  });
});
