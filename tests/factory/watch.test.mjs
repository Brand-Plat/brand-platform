// Tests for the factory watch page (T0-155): tools/factory/watch/model.mjs and the server in tools/factory/watch.mjs.
// Run: node --test tests/factory/watch.test.mjs
import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, it } from 'node:test';
import { pendingSummary } from '../../tools/factory/run.mjs';
import { feedEntries, flowOf, founderAlerts, gateResults, hostAllowed, mergeFeeds, prState, projectDirFor, relativeTo, runView, sessionOrigin, sessionStages, stageLine, toolSummary } from '../../tools/factory/watch/model.mjs';
import { handler, notifyCommand } from '../../tools/factory/watch.mjs';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const STAGES = ['plan', 'implement', 'verify', 'publish'];
const use = (costUsd, durationMs, sessionId) => ({ costUsd, turns: 3, durationMs, ...(sessionId ? { sessionId } : {}) });
const line = (o) => JSON.stringify(o);
const assistant = (timestamp, content, extra = {}) => line({ type: 'assistant', timestamp, sessionId: 's-1', entrypoint: 'sdk-cli', message: { role: 'assistant', content }, ...extra });

// a run waiting for the founder at founder_plan, after a launch the founder sent back (the shape of .factory/runs/T0-027)
const WAITING = {
  runId: 'run-1',
  task: 'T0-027',
  branch: 'feat/t0-027-test-stack',
  steps: [
    { step: 1, stage: 'plan', outcome: 'revise', reason: 'founder_plan: change\\n\\nthe plan', usage: use(1.5, 1000, 's-plan'), session: { id: 's-plan' }, at: '2026-12-19T08:11:30.000Z' },
    { step: 'final', stage: 'plan', outcome: 'waiting', reason: 'waiting for the founder at founder_plan', at: '2026-12-19T08:13:44.000Z' },
  ],
  resume: { stage: 'plan', gate: 'founder_plan', pending: { outcome: 'pass', usage: use(2, 3000, 's-plan'), session: { id: 's-plan', resumed: true } } },
};

describe('a run as the page shows it', () => {
  it('a founder wait: waiting at its stage, the founder needed with the command to answer, cost with the launch waiting at the gate', () => {
    const summary = pendingSummary('T0-027', WAITING, []);
    const v = runView({ record: WAITING, scores: [{ scorer: 'plan-quality', label: 'testable', usage: use(0.25, 500) }], summary, stages: STAGES });
    assert.equal(v.phase, 'waiting');
    assert.equal(v.stage, 'plan');
    assert.equal(v.needsFounder, true);
    assert.equal(v.gate, 'founder_plan');
    assert.equal(v.command, 'pnpm factory approve T0-027, or pnpm factory revise T0-027 "<what to change>"');
    // the resumed launch reports its session's total, $2, so it cost $0.50 over the first launch's $1.50
    assert.equal(v.costUsd, 2.25);
    // the steps, the launch waiting at the gate and the grader add up to the run's cost
    const parts = v.steps.reduce((a, st) => a + st.costUsd, 0) + v.pending.costUsd + v.graderUsd;
    assert.equal(parts, v.costUsd);
    assert.deepEqual([v.pending.stage, v.pending.costUsd, v.graderUsd], ['plan', 0.5, 0.25]);
    assert.equal(v.agentMs, 4500);
    assert.equal(v.returns, 1);
    assert.deepEqual(v.grades, [{ scorer: 'plan-quality', label: 'testable' }]);
    assert.equal(v.steps[0].reason, 'founder_plan: change the plan');
    assert.deepEqual(v.stages.map((s) => [s.name, s.state, s.returns]), [['plan', 'waiting', 1], ['implement', 'todo', 0], ['verify', 'todo', 0], ['publish', 'todo', 0]]);
  });

  it('a machine wait does not need the founder; a launch recorded twice on resume counts once', () => {
    const record = {
      runId: 'run-2',
      task: 'T0-070',
      steps: [
        { step: 1, stage: 'plan', outcome: 'pass', usage: use(1, 100) },
        { step: 1, stage: 'plan', outcome: 'pass', usage: use(1, 100) },
        { step: 'final', stage: 'implement', outcome: 'waiting', reason: 'machine problem: the harness gave no answer' },
      ],
      resume: { stage: 'implement', gate: 'machine problem' },
    };
    const v = runView({ record, summary: pendingSummary('T0-070', record, []), stages: STAGES });
    assert.equal(v.phase, 'waiting');
    assert.equal(v.needsFounder, false);
    assert.equal(v.costUsd, 1);
    assert.deepEqual(v.steps.map((s) => s.costUsd), [1, 0, 0], 'the second record of the launch costs nothing, so the steps add up to the run');
    assert.deepEqual(v.stages.map((s) => s.state), ['passed', 'waiting', 'todo', 'todo']);
  });

  it('each state in one word: running under a live lock, done after end, stopped, interrupted', () => {
    const passed = { runId: 'r', task: 'T1', steps: [{ step: 1, stage: 'plan', outcome: 'pass' }] };
    assert.equal(pendingSummary('T1', passed, [], { live: true, pid: 1, startedAt: 'now' }).phase, 'running');
    assert.equal(pendingSummary('T1', { steps: [{ step: 9, stage: 'end', outcome: 'pass' }] }, []).phase, 'done');
    assert.equal(pendingSummary('T1', { steps: [{ step: 'final', stage: 'review', outcome: 'stopped', reason: 'return 4 exceeds loopLimit 3' }] }, []).phase, 'stopped');
    assert.equal(pendingSummary('T1', passed, []).phase, 'interrupted');
    assert.equal(pendingSummary('T1', passed, []).command, 'pnpm factory run T1');
    const running = runView({ record: passed, summary: pendingSummary('T1', passed, [], { live: true }), stages: STAGES });
    assert.deepEqual(stageLine(STAGES, passed.steps, 'implement', 'running').map((s) => s.state), ['passed', 'active', 'todo', 'todo']);
    assert.equal(running.phase, 'running');
  });
});

describe('the stage graph', () => {
  it('lists each stage with its worker, founder gates and where each outcome sends it', () => {
    const flow = flowOf({
      stages: {
        plan: { worker: 'planner', description: 'Plan it.', gates: { founder_plan: { when: 'x' } }, to: [{ stage: 'plan', when: 'revise', 'x-local': { outcome: 'revise' } }, { stage: 'implement', 'x-local': { outcome: 'pass' } }] },
        implement: { worker: 'implementer', to: 'verify' },
      },
    });
    assert.deepEqual(flow[0], { name: 'plan', worker: 'planner', description: 'Plan it.', gates: ['founder_plan'], to: [{ stage: 'plan', outcome: 'revise', when: 'revise' }, { stage: 'implement', outcome: 'pass', when: '' }] });
    assert.deepEqual(flow[1].to, [{ stage: 'verify', outcome: '', when: '' }]);
    assert.deepEqual(flowOf(null), []);
  });
});

describe('the live feed', () => {
  const ROOT = 'C:\\Users\\me\\worktrees\\t0-027';
  const TEXT = [
    line({ type: 'user', timestamp: '2026-12-19T08:00:00.000Z', entrypoint: 'sdk-cli', sessionId: 's-1', message: { role: 'user', content: 'plan the task' } }),
    assistant('2026-12-19T08:00:01.000Z', [{ type: 'text', text: 'Reading the task.' }, { type: 'tool_use', name: 'Read', input: { file_path: `${ROOT}\\docs\\adr\\0032.md` } }]),
    line({ type: 'user', timestamp: '2026-12-19T08:00:02.000Z', sessionId: 's-1', message: { role: 'user', content: [{ type: 'tool_result', content: 'SECRET FILE CONTENTS' }] } }),
    assistant('2026-12-19T08:00:03.000Z', [{ type: 'tool_use', name: 'Bash', input: { command: 'pnpm test', description: 'Run tests' } }], { isSidechain: true }),
    '{"type":"assistant","timestamp":"2026-12-19T08:00:04', // the last line of a file still being written
  ].join('\n');

  it('lists the assistant messages and tool calls with a one-line summary, never a tool result', () => {
    const entries = feedEntries(TEXT, { label: 'plan', root: ROOT });
    assert.deepEqual(
      entries.map((e) => [e.kind, e.tool ?? '', e.text, e.sidechain]),
      [
        ['message', '', 'Reading the task.', false],
        ['tool', 'Read', 'docs\\adr\\0032.md', false],
        ['tool', 'Bash', 'pnpm test', true],
      ],
    );
    assert.ok(!JSON.stringify(entries).includes('SECRET FILE CONTENTS'));
    assert.ok(!JSON.stringify(entries).includes('plan the task'));
    assert.equal(entries[0].label, 'plan');
  });

  it("carries each entry's message id and output tokens, so a message is counted once", () => {
    const usage = assistant('2026-12-19T08:00:05.000Z', [{ type: 'tool_use', name: 'Grep', input: { pattern: 'x' } }]).replace('"message":{', '"message":{"id":"msg_1","usage":{"output_tokens":420},');
    const [entry] = feedEntries(usage);
    assert.equal(entry.message, 'msg_1');
    assert.equal(entry.tokens, 420);
    assert.equal(feedEntries(TEXT)[0].tokens, 0);
  });

  it('leaves out what was written before the run started', () => {
    assert.deepEqual(feedEntries(TEXT, { since: Date.parse('2026-12-19T08:00:02.000Z') }).map((e) => e.tool), ['Bash']);
  });

  it('summarises a call by its command, file or pattern, and the worktree path drops in any case or slash', () => {
    assert.equal(toolSummary('Grep', { pattern: 'G-058', path: `${ROOT}\\tools` }, ROOT), 'G-058 in tools');
    assert.equal(toolSummary('Skill', { skill: 'blast-radius' }), 'blast-radius');
    assert.equal(toolSummary('TodoWrite', { todos: [] }), '');
    assert.equal(toolSummary('Bash', { command: `x${'y'.repeat(400)}` }).length, 240);
    assert.equal(relativeTo('c:/users/me/worktrees/t0-027/a.md', ROOT), 'a.md');
  });

  it('merges sessions oldest first and keeps the newest', () => {
    const a = [{ at: '2026-12-19T08:00:03.000Z', text: 'a' }];
    const b = [{ at: '2026-12-19T08:00:01.000Z', text: 'b' }, { at: '2026-12-19T08:00:05.000Z', text: 'c' }];
    assert.deepEqual(mergeFeeds([a, b]).map((e) => e.text), ['b', 'a', 'c']);
    assert.deepEqual(mergeFeeds([a, b], 2).map((e) => e.text), ['a', 'c']);
  });

  it('names a session by the stages it served, else by who started it', () => {
    assert.equal(sessionStages(WAITING, 's-plan'), 'plan');
    assert.equal(sessionStages(WAITING, 'other'), '');
    assert.equal(sessionOrigin(TEXT), 'factory');
    assert.equal(sessionOrigin(line({ type: 'user', entrypoint: 'cli' })), 'interactive');
  });

  it("finds Claude Code's folder for the worktree", () => {
    assert.equal(projectDirFor('/home/me/brand-platform-worktrees/t0-027', '/home/me/.claude'), path.join('/home/me/.claude', 'projects', path.resolve('/home/me/brand-platform-worktrees/t0-027').replace(/[^a-zA-Z0-9]/g, '-')));
  });
});

describe('desktop notifications', () => {
  const view = (task, steps, needsFounder = true) => ({ task, runId: `run-${task}`, needsFounder, gate: 'founder_plan', stage: 'plan', command: `pnpm factory approve ${task}`, steps: Array.from({ length: steps }) });

  it('a run that starts waiting for the founder notifies once; the same wait does not notify again', () => {
    const first = founderAlerts(new Set(), [view('T0-027', 2), view('T0-070', 3, false)]);
    assert.deepEqual(first.alerts, [{ task: 'T0-027', title: 'T0-027 waits for you', body: 'founder_plan: pnpm factory approve T0-027' }]);
    assert.deepEqual(founderAlerts(first.seen, [view('T0-027', 2)]).alerts, []);
  });

  it('the same run waiting again later, with more steps, notifies again', () => {
    const first = founderAlerts(new Set(), [view('T0-027', 2)]);
    assert.equal(founderAlerts(first.seen, [view('T0-027', 4)]).alerts.length, 1);
  });

  it("the notification's text goes in the environment, never in the command line", () => {
    for (const platform of ['win32', 'darwin', 'linux']) {
      const [, args] = notifyCommand(platform);
      assert.ok(args.join(' ').includes('FACTORY_TITLE'), platform);
    }
  });
});

describe('gates and the pull request', () => {
  it('gates without their logs', () => {
    assert.deepEqual(gateResults({ sha: 'abc', results: [{ id: 'G-005', command: 'node x', code: 0, log: 'LOG' }, { id: 'G-062', command: 'y', code: 1, log: 'LOG' }] }), {
      sha: 'abc',
      gates: [
        { id: 'G-005', command: 'node x', passed: true },
        { id: 'G-062', command: 'y', passed: false },
      ],
    });
    assert.equal(gateResults(null), null);
  });

  it("the pull request's state, checks and merge-queue entry", () => {
    const live = { number: 48, url: 'u', state: 'OPEN', mergedAt: null, statusCheckRollup: [{ name: 'gates', status: 'COMPLETED', conclusion: 'FAILURE' }, { name: 'post', status: 'COMPLETED', conclusion: 'SKIPPED' }, { name: 'docs', status: 'IN_PROGRESS', conclusion: '' }] };
    assert.deepEqual(prState({ pr: 48 }, live, { state: 'AWAITING_CHECKS', position: 2 }), { number: 48, url: 'u', state: 'open', checks: { passed: 1, failed: ['gates'], pending: 1 }, queue: { state: 'awaiting_checks', position: 2 } });
    assert.equal(prState({ pr: 48 }, { ...live, mergedAt: '2026-12-19T00:00:00Z' }).state, 'merged');
    assert.equal(prState(null), null);
  });
});

describe('the server', () => {
  const watch = { state: () => ({ current: [] }), feed: (task) => ({ task, entries: [], sessions: [] }) };
  const serve = async () => {
    const server = createServer(handler(watch, () => server.address().port));
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    return server;
  };
  const ask = (port, { method = 'GET', pathname = '/', host = `127.0.0.1:${port}` } = {}) =>
    new Promise((resolve, reject) => {
      const req = request({ host: '127.0.0.1', port, method, path: pathname, headers: { host } }, (res) => {
        let body = '';
        res.on('data', (c) => (body += c));
        res.on('end', () => resolve({ status: res.statusCode, body, headers: res.headers }));
      });
      req.on('error', reject);
      req.end();
    });

  it('listens on 127.0.0.1 and answers GET from 127.0.0.1 or localhost: the page, the state and a feed', async () => {
    const server = await serve();
    const { port } = server.address();
    try {
      assert.equal(server.address().address, '127.0.0.1');
      const page = await ask(port);
      assert.equal(page.status, 200);
      assert.match(page.body, /<title>Factory watch<\/title>/);
      assert.match(page.headers['content-security-policy'], /default-src 'self'/);
      assert.deepEqual(JSON.parse((await ask(port, { pathname: '/api/state', host: `localhost:${port}` })).body), { current: [] });
      assert.equal(JSON.parse((await ask(port, { pathname: '/api/feed?task=T0-027' })).body).task, 'T0-027');
      assert.equal((await ask(port, { pathname: '/../package.json' })).status, 404);
      for (const pathname of ['/figures.js', '/peak-chart.js', '/metric-tiles.js', '/tool-group.js', '/flow.js', '/dot-flow.js', '/skyline.js', '/wheel.js']) {
        const script = await ask(port, { pathname });
        assert.equal(script.status, 200, pathname);
        assert.match(script.headers['content-type'], /^text\/javascript/);
      }
      const icon = await ask(port, { pathname: '/icons/bell.svg' });
      assert.equal(icon.status, 200);
      assert.equal(icon.headers['content-type'], 'image/svg+xml');
      for (const pathname of ['/icons/missing.svg', '/icons/%2e%2e%2fapp.js', '/icons/Bell.svg', '/icons/bell.svg.bak']) assert.equal((await ask(port, { pathname })).status, 404, pathname);
    } finally {
      server.close();
    }
  });

  it('refuses another Host and every method but GET', async () => {
    const server = await serve();
    const { port } = server.address();
    try {
      assert.equal((await ask(port, { pathname: '/api/state', host: `attacker.example:${port}` })).status, 403);
      assert.equal((await ask(port, { pathname: '/api/state', host: '127.0.0.1:1' })).status, 403);
      for (const method of ['POST', 'PUT', 'DELETE']) assert.equal((await ask(port, { method, pathname: '/api/state' })).status, 405);
    } finally {
      server.close();
    }
  });

  it('hostAllowed takes the exact port', () => {
    assert.equal(hostAllowed('127.0.0.1:3747', 3747), true);
    assert.equal(hostAllowed('localhost:3747', 3747), true);
    assert.equal(hostAllowed('127.0.0.1.attacker.example:3747', 3747), false);
    assert.equal(hostAllowed(undefined, 3747), false);
  });
});

// The page's own browser modules are classic scripts that set window.<Name>; their pure parts run here on a bare window.
describe("the page's components", async () => {
  globalThis.window = globalThis.window ?? {};
  const dir = path.resolve(import.meta.dirname, '../../tools/factory/watch');
  for (const file of ['tool-group.js', 'flow.js', 'peak-chart.js', 'metric-tiles.js', 'dot-flow.js', 'skyline.js', 'wheel.js']) await import(pathToFileURL(path.join(dir, file)).href);
  const { ToolGroup, Flow, PeakChart, MetricTiles, DotFlow } = globalThis.window;

  it("every activity frame lights only dots that exist on the 7 by 7 grid, and each pattern moves", () => {
    for (const [name, frames] of Object.entries(DotFlow.patterns)) {
      assert.ok(frames.length > 2, name);
      for (const f of frames) assert.ok(f.every((i) => Number.isInteger(i) && i >= 0 && i < 49), `${name}: ${f}`);
      assert.ok(new Set(frames.map((f) => [...f].sort((a, b) => a - b).join())).size > 2, `${name} changes from frame to frame`);
    }
  });

  it('a tile counts numbers and h:mm times, and shows anything else as it is', () => {
    const { parse, show } = MetricTiles;
    assert.deepEqual(parse('94.30'), { kind: 'num', n: 94.3, dec: 2, text: '94.30' });
    assert.equal(show(parse('94.30'), 47.15), '47.15');
    assert.deepEqual(parse('1:05'), { kind: 'time', n: 65, text: '1:05' });
    assert.equal(show(parse('1:05'), 32), '0:32');
    assert.equal(parse('-').kind, 'text');
    assert.equal(parse(23).n, 23);
  });

  it('a tool group says what it did in words, and leaves running commands out while it is pending', () => {
    const t = (category) => ({ category });
    assert.equal(ToolGroup.summary([t('file'), t('file'), t('search'), t('command')], false), '2 files, 1 search and 1 command');
    assert.equal(ToolGroup.summary([t('file'), t('search'), t('search'), t('command')], true), '1 file and 2 searches');
    assert.equal(ToolGroup.summary([t('generic')], false), '');
  });

  it("the agent time line passes through every run's value and never overshoots between them", () => {
    const data = [3, 3, 12, 4, 40, 15];
    const { ys, norm, peak } = PeakChart.resample(data);
    assert.equal(peak, 4, 'the peak is the longest run');
    const at = (i) => ys[Math.round((i / (data.length - 1)) * (ys.length - 1))];
    for (let i = 0; i < data.length - 1; i++) {
      // the samples between two runs stay between their two heights (a monotone curve)
      // the samples that fall inside this stretch (a run's own position is usually between two samples)
      const a = Math.ceil((i / (data.length - 1)) * (ys.length - 1));
      const b = Math.floor(((i + 1) / (data.length - 1)) * (ys.length - 1));
      const lo = Math.min(norm[i], norm[i + 1]) - 1e-6;
      const hi = Math.max(norm[i], norm[i + 1]) + 1e-6;
      for (let j = a; j <= b; j++) assert.ok(ys[j] >= lo && ys[j] <= hi, `sample ${j} between runs ${i} and ${i + 1}`);
      assert.ok(Math.abs(at(i) - norm[i]) < 0.02, `the line passes through run ${i}`);
    }
    assert.deepEqual([...PeakChart.resample([5, 5, 5]).ys].every((y) => y === 0.5), true, 'equal runs draw a level line');
  });

  it('an edge leaves the side facing its target and arrives square-on at the facing side', () => {
    const a = { x: 0, y: 0, w: 200, h: 100 };
    const right = Flow.route(a, { x: 500, y: 20, w: 200, h: 100 });
    assert.deepEqual([right.p0, right.tip, right.into], [{ x: 200, y: 50 }, { x: 500, y: 70 }, [1, -0]]);
    const below = Flow.route(a, { x: 40, y: 400, w: 200, h: 100 });
    assert.deepEqual([below.p0, below.tip, below.into], [{ x: 100, y: 100 }, { x: 140, y: 400 }, [-0, 1]]);
  });
  it('draws each stage wedge with the same nine commands and fills it by its share of the busiest stage', () => {
    const { sectorPath, fillRadius } = window.Wheel;
    const commands = (d) => d.match(/[MALZ]/g).join('');
    const small = sectorPath(22, 30, 0, 40, 1.1, 7, 12);
    const big = sectorPath(22, 148, 0, 40, 1.1, 7, 12);
    assert.equal(commands(small), 'MAAALAAAZ');
    assert.equal(commands(big), commands(small), 'every size has the same commands, so a wedge can be redrawn as it grows');
    assert.ok(!/NaN|Infinity/.test(small + big));
    assert.equal(fillRadius(0, 10), 22, 'an empty stage stays at the hub');
    assert.equal(fillRadius(10, 10), 148, 'the busiest stage fills its wedge');
    assert.equal(fillRadius(5, 10), 85);
    assert.equal(fillRadius(3, 0), 22, 'no steps at all leaves every wedge empty');
  });
  it('lays the last 365 days out in columns of eight days, with levels and streaks', () => {
    const { layout, riseOf } = window.Skyline;
    const now = new Date(2026, 11, 21, 15, 30);
    const at = (m, d, h) => new Date(2026, m, d, h, 10).toISOString();
    const times = [at(11, 21, 14), at(11, 21, 9), at(11, 20, 9), at(11, 19, 23), at(0, 5, 8), '2024-01-01T00:00:00Z'];
    const year = layout(times, 'Yearly', now);
    assert.equal(year.rows, 8);
    assert.equal(year.cells.length, 365, 'one slot per day of the last year');
    assert.equal(year.cols, Math.ceil(365 / 8));
    assert.equal(new Date(year.cells[0].start).getDate(), 22, 'the first slot is 364 days before today');
    assert.equal(new Date(year.cells.at(-1).start).getDate(), 21, 'the last cell is today');
    assert.equal(year.total, 5, 'steps older than a year are left out');
    assert.equal(year.top.count, 2);
    assert.deepEqual([year.longest.days, year.current.days], [3, 3]);
    assert.ok(year.cells.every((c) => (c.count === 0) === (c.level === 0) && c.level <= 4));
    assert.equal(riseOf(0, 0), 0, 'every bar starts flat');
    assert.equal(riseOf(1, 1), 1, 'and is fully up at the end of the morph');
    assert.ok(riseOf(0.4, 0) > riseOf(0.4, 1), 'the wave starts at the oldest week');
  });
});

describe("the page's figures (tools/factory/watch/figures.js)", async () => {
  globalThis.window = globalThis.window ?? {};
  await import(pathToFileURL(path.join(ROOT_DIR, 'tools/factory/watch/figures.js')).href);
  const F = globalThis.window.Figures;
  const step = (stage, outcome, at, extra = {}) => ({ step: 1, stage, outcome, at, ...extra });
  const final = (stage, outcome, at, reason = '') => ({ step: 'final', stage, outcome, at, reason });

  it('a run counts as pnpm factory:metrics counts it: a spike is not a merge, a waiting launch once, its tokens included', async () => {
    const { runMetrics } = await import('../../tools/factory/metrics.mjs');
    const tokens = { input: 10, output: 0, cacheRead: 0, cacheWrite: 0 };
    const spike = { task: 'S-001', runId: 'a', steps: [step('merge', 'pass', '2026-12-20T10:00:00Z', { spike: true }), step('end', 'pass', '2026-12-20T10:01:00Z')] };
    const launch = { costUsd: 1, durationMs: 5, turns: 1, sessionId: 's', tokens };
    const twice = { task: 'T0-002', runId: 'b', steps: [step('plan', 'pass', '2026-12-20T10:00:00Z', { usage: launch }), final('plan', 'waiting', '2026-12-20T10:01:00Z', 'waiting for the founder at founder_plan')], resume: { stage: 'plan', gate: 'founder_plan', pending: { outcome: 'pass', usage: launch } } };
    const pendingOnly = { task: 'T0-003', runId: 'c', steps: [final('plan', 'waiting', '2026-12-20T10:01:00Z', 'waiting for the founder at founder_plan')], resume: { stage: 'plan', gate: 'founder_plan', pending: { outcome: 'pass', usage: launch } } };
    const records = [spike, twice, pendingOnly];
    const views = records.map((record) => runView({ record, stages: STAGES }));
    const page = F.figuresOf(views);
    const report = records.map((r) => runMetrics(r));
    assert.equal(page.merged, 0, 'a spike reaches the end without a merge');
    assert.equal(page.agentSteps, report.reduce((a, m) => a + m.agentSteps, 0));
    assert.equal(page.agentSteps, 2, 'the launch on the step and in resume.pending counts once');
    assert.equal(page.tokens.input, 20, "a launch only in resume.pending brings its tokens");
    assert.equal(page.costUsd, report.reduce((a, m) => a + m.costUsd, 0));
    assert.equal(page.costPerMergedUsd, null);
  });

  it('a run that resumed is open in History, whatever its last step says', () => {
    const waitingStep = [final('plan', 'waiting', '2026-12-20T10:00:00Z', 'waiting for the founder at founder_plan')];
    assert.equal(F.outcomeOf({ phase: 'running', steps: waitingStep }), 'open');
    assert.equal(F.outcomeOf({ phase: 'running', steps: [final('verify', 'stopped', '2026-12-20T10:00:00Z')] }), 'open');
    assert.equal(F.outcomeOf({ phase: 'waiting', steps: waitingStep }), 'waiting');
    assert.equal(F.outcomeOf({ phase: 'stopped', steps: [] }), 'stopped');
    assert.equal(F.outcomeOf({ phase: 'done', metrics: { merged: true }, steps: [] }), 'merged');
    assert.equal(F.outcomeOf({ archived: true, phase: 'done', steps: [step('end', 'pass', '2026-12-20T10:00:00Z')] }), 'ended');
  });

  it('only an agent stage that has been quiet for 20 minutes may be stuck', () => {
    const now = Date.parse('2026-12-20T12:00:00Z');
    const quiet = { phase: 'running', agentStage: true, quietSince: '2026-12-20T11:39:00Z', updatedAt: '2026-12-20T08:00:00Z' };
    assert.equal(F.mayBeStuck(quiet, now), true);
    assert.equal(F.mayBeStuck({ ...quiet, quietSince: '2026-12-20T11:45:00Z' }, now), false, 'a run that resumed or wrote 15 minutes ago');
    assert.equal(F.mayBeStuck({ ...quiet, agentStage: false }, now), false, 'publish or merge waiting on CI or the queue');
    assert.equal(F.mayBeStuck({ ...quiet, phase: 'waiting' }, now), false);
    assert.equal(F.quietFor(quiet, now), 21 * 60000);
  });

  it('over time, each step counts on its own day and the rest of the run on its last', () => {
    const run = {
      task: 'T0-001', updatedAt: '2026-12-03T12:00:00', metrics: { costUsd: 7 },
      steps: [step('plan', 'pass', '2026-12-01T12:00:00', { costUsd: 2 }), step('implement', 'fail', '2026-12-02T12:00:00', { costUsd: 4 }), step('verify', 'pass', '2026-12-03T12:00:00', { costUsd: 0 })],
    };
    const cost = F.bucketsOf([run], F.costPieces);
    assert.equal(cost.grain, 'day');
    assert.deepEqual(cost.buckets.map((b) => b.value), [2, 4, 1], 'the dollar left over (graders) on the last day');
    assert.equal(cost.buckets[1].runs[0].value, 4);
    assert.deepEqual(F.bucketsOf([run], F.returnPieces).buckets.map((b) => b.value), [1], 'one return, on the day it happened');
    const long = { ...run, steps: [step('plan', 'pass', '2026-01-05T12:00:00', { costUsd: 1 }), step('plan', 'pass', '2026-03-02T12:00:00', { costUsd: 1 })], metrics: { costUsd: 2 } };
    const weeks = F.bucketsOf([long], F.costPieces);
    assert.equal(weeks.grain, 'week');
    assert.equal(new Date(weeks.buckets[0].from).getDay(), 1, 'weeks start on Monday');
    assert.equal(weeks.buckets.length, 9);
    assert.deepEqual(F.bucketsOf([], F.costPieces), { grain: 'day', buckets: [] });
  });

  it('the window before a period, and how a figure moved against it', () => {
    const now = new Date(2026, 11, 20, 15, 0);
    const today = F.previousWindow('today', now);
    assert.deepEqual([today.from, today.to, today.name], [new Date(2026, 11, 19).getTime(), new Date(2026, 11, 20).getTime(), 'yesterday']);
    const week = F.previousWindow('7d', now);
    assert.equal(week.to - week.from, 7 * 86400000);
    assert.equal(F.previousWindow('all', now), null);
    assert.equal(F.change(12, 10, 'the 7 days before'), '↑ 20% vs the 7 days before');
    assert.equal(F.change(5, 0, 'yesterday'), 'none yesterday');
    assert.equal(F.change(0, 0, 'the 7 days before'), 'none in the 7 days before either');
    assert.equal(F.change(3, 3, 'yesterday'), 'same as yesterday');
  });

  it('a return is named by its cause', () => {
    assert.equal(F.causeOf({ stage: 'verify', reason: 'gates failed: G-005' }), 'gates failed');
    assert.equal(F.causeOf({ stage: 'review', reason: '' }), 'reviewer');
    assert.equal(F.causeOf({ stage: 'implement', reason: 'tests broke at 1a2b3c4d. More' }), 'tests broke at');
  });
});

describe('an open run on the server', () => {
  it("is quiet since its start, its newest step or its agents' newest write, a subagent's included", async (t) => {
    const { cpSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } = await import('node:fs');
    const os = await import('node:os');
    const { createWatch } = await import('../../tools/factory/watch.mjs');
    const top = mkdtempSync(path.join(os.tmpdir(), 'watch-'));
    t.after(() => rmSync(top, { recursive: true, force: true }));
    const home = path.join(top, 'home');
    const config = path.join(top, 'claude');
    cpSync(path.join(ROOT_DIR, 'factory'), path.join(home, 'factory'), { recursive: true });
    const runs = path.join(home, '.factory/runs');
    mkdirSync(path.join(runs, 'T0-001'), { recursive: true });
    mkdirSync(path.join(runs, '.locks'), { recursive: true });
    const record = { task: 'T0-001', runId: 'r1', steps: [{ step: 1, stage: 'plan', outcome: 'pass', at: '2026-12-20T08:00:00.000Z' }], resume: { stage: 'implement' } };
    writeFileSync(path.join(runs, 'T0-001/run.json'), JSON.stringify(record));
    writeFileSync(path.join(runs, '.locks/T0-001.json'), JSON.stringify({ pid: process.pid, startedAt: '2026-12-20T09:00:00.000Z' }));
    const watch = createWatch({ home, configDir: config });
    const view = () => watch.state().current.find((r) => r.task === 'T0-001');
    assert.equal(view().agentStage, true, 'implement is an agent stage');
    assert.equal(view().quietSince, '2026-12-20T09:00:00.000Z', 'the resume, not the step from hours before');
    const project = projectDirFor(path.resolve(home, '../brand-platform-worktrees/t0-001'), config);
    mkdirSync(path.join(project, 's-1/subagents'), { recursive: true });
    const sub = path.join(project, 's-1/subagents/a.jsonl');
    writeFileSync(sub, '{}\n');
    utimesSync(sub, new Date('2026-12-20T10:30:00Z'), new Date('2026-12-20T10:30:00Z'));
    assert.equal(view().quietSince, '2026-12-20T10:30:00.000Z', "a subagent's write");
  });
});
