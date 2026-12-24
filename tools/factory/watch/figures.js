// The watch page's figures, kept apart from drawing so tests can load them (T0-155). A run's own numbers come from the
// server as `r.metrics`, which pnpm factory:metrics makes the same way (tools/factory/metrics.mjs runMetrics); this file
// only adds them up, groups them by period and reads a run's state. No markup and no DOM here.
window.Figures = (() => {
  const DAY = 86400000;
  const TOKEN_KINDS = ['input', 'output', 'cacheRead', 'cacheWrite'];
  const median = (values) => {
    if (!values.length) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  };
  const lastAt = (r) => Date.parse(r.updatedAt ?? r.startedAt) || 0;

  /** The Metrics tab's figures over a list of runs: the sums of each run's own metrics, as pnpm factory:metrics adds them. (T0-155) */
  function figuresOf(runs) {
    const m = runs.map((r) => r.metrics ?? {});
    const sum = (key) => m.reduce((a, x) => a + (Number(x[key]) || 0), 0);
    const tokens = Object.fromEntries(TOKEN_KINDS.map((k) => [k, m.reduce((a, x) => a + (Number(x.tokens?.[k]) || 0), 0)]));
    const costUsd = sum('costUsd');
    const merged = m.filter((x) => x.merged).length;
    return {
      runs: runs.length,
      costUsd,
      merged,
      costPerMergedUsd: merged ? costUsd / merged : null,
      medianAgentMs: median(m.map((x) => Number(x.agentMs) || 0)),
      agentSteps: sum('agentSteps'),
      returns: sum('returns'),
      founderStops: sum('founderStops'),
      tokens,
    };
  }

  /** How a figure moved against the window before the period: "↑ 12% vs the 7 days before". (T0-155) */
  function change(now, before, name) {
    if (before == null || name == null) return '';
    const none = name === 'yesterday' ? 'none yesterday' : `none in ${name}`;
    if (!before) return now ? none : `${none} either`;
    const pct = Math.round(((now - before) / before) * 100);
    return pct === 0 ? `same as ${name}` : `${pct > 0 ? '↑' : '↓'} ${Math.abs(pct)}% vs ${name}`;
  }

  function periodStart(id, now) {
    if (id === 'today') return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    if (id === '7d') return now.getTime() - 7 * DAY;
    if (id === '30d') return now.getTime() - 30 * DAY;
    return -Infinity;
  }

  /** The window just before the period picked, as long as it (yesterday for Today), and how to name it; null for All. (T0-155) */
  function previousWindow(id, now) {
    if (id === 'all') return null;
    const start = periodStart(id, now);
    const from = id === 'today' ? new Date(new Date(start).setDate(new Date(start).getDate() - 1)).getTime() : start - (now.getTime() - start);
    return { from, to: start, name: { today: 'yesterday', '7d': 'the 7 days before', '30d': 'the 30 days before' }[id] };
  }

  /** (T0-155)
   * The pieces of a run by the time they happened, for charts over time: each step's cost at that step, and the rest
   * of the run's cost (graders, a launch waiting at a gate) at its last activity; each return at the step that made it.
   */
  function costPieces(r) {
    const steps = (r.steps ?? []).filter((st) => st.costUsd > 0).map((st) => ({ at: Date.parse(st.at) || lastAt(r), value: st.costUsd }));
    const rest = (r.metrics?.costUsd ?? r.costUsd ?? 0) - steps.reduce((a, p) => a + p.value, 0);
    return rest > 1e-9 ? [...steps, { at: lastAt(r), value: rest }] : steps;
  }
  const returnPieces = (r) => (r.steps ?? []).filter((st) => st.step !== 'final' && (st.outcome === 'revise' || st.outcome === 'fail')).map((st) => ({ at: Date.parse(st.at) || lastAt(r), value: 1 }));

  /* (T0-155)
   * Over time: pieces summed by day, week or month, so a chart keeps the same number of columns however many runs
   * there are. The grain follows the span: days up to two weeks, weeks up to six months, then months, in local time,
   * weeks from Monday. Empty days, weeks or months between the first and the last are kept as zero.
   */
  function bucketsOf(runs, piecesOf) {
    const pieces = runs.flatMap((r) => piecesOf(r).map((p) => ({ ...p, run: r })));
    if (!pieces.length) return { grain: 'day', buckets: [] };
    const times = pieces.map((p) => p.at);
    const span = (Math.max(...times) - Math.min(...times)) / DAY;
    const grain = span <= 14 ? 'day' : span <= 182 ? 'week' : 'month';
    const startOf = (ms) => {
      const d = new Date(ms);
      d.setHours(0, 0, 0, 0);
      if (grain === 'week') d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
      if (grain === 'month') d.setDate(1);
      return d;
    };
    const next = (d) => {
      const n = new Date(d);
      if (grain === 'day') n.setDate(n.getDate() + 1);
      else if (grain === 'week') n.setDate(n.getDate() + 7);
      else n.setMonth(n.getMonth() + 1);
      return n;
    };
    const buckets = [];
    for (let d = startOf(Math.min(...times)), end = Math.max(...times); d.getTime() <= end; d = next(d)) {
      const from = d.getTime();
      const to = next(d).getTime();
      const here = pieces.filter((p) => p.at >= from && p.at < to);
      const byRun = new Map();
      for (const p of here) byRun.set(p.run, (byRun.get(p.run) ?? 0) + p.value);
      buckets.push({ from, value: here.reduce((a, p) => a + p.value, 0), runs: [...byRun].map(([run, value]) => ({ run, value })) });
    }
    return { grain, buckets };
  }

  /** A run's outcome for History, from its phase first: a run that has resumed is open, whatever its last step says. (T0-155) */
  function outcomeOf(r) {
    if (r.metrics?.merged) return 'merged';
    if (!r.archived && r.phase === 'running') return 'open';
    const last = (r.steps ?? []).at(-1);
    if (r.needsFounder || r.phase === 'waiting' || (last?.step === 'final' && last.outcome === 'waiting')) return 'waiting';
    if (r.phase === 'stopped' || (last?.step === 'final' && last.outcome === 'stopped')) return 'stopped';
    return r.archived ? 'ended' : 'open';
  }

  /* (T0-155)
   * A run that says it is running, at a stage an agent works, whose agents have written nothing for this long may be
   * stuck: a hung agent looks the same as a busy one until then. The foreman's stages (verify, publish, merge,
   * handoff) wait on gates, CI and the merge queue with no agent writing, so they are never flagged. The server's
   * quietSince is the newest of the run's start or resume, its newest step and its agents' newest session file,
   * subagents' included.
   */
  const STUCK_MS = 20 * 60000;
  const quietFor = (r, now) => now - (Date.parse(r.quietSince ?? '') || lastAt(r));
  const mayBeStuck = (r, now) => r.phase === 'running' && r.agentStage === true && quietFor(r, now) > STUCK_MS;

  /** A return's cause in a few words, so the same kind of failure counts together across runs. (T0-155) */
  function causeOf(st) {
    const reason = String(st.reason ?? '');
    if (!reason) return st.stage === 'review' ? 'reviewer' : st.stage === 'audit-tests' ? 'test audit' : 'no reason';
    if (/^founder_\w+:/.test(reason)) return 'your changes';
    if (/^gates failed/.test(reason)) return 'gates failed';
    if (/^checks not green/.test(reason)) return 'PR checks failed';
    if (/^the plan does not pass/.test(reason)) return 'plan check failed';
    if (/^the push was refused/.test(reason)) return 'push refused';
    if (/made no new commit/.test(reason)) return 'no new commit';
    if (/^codex exited/.test(reason)) return 'reviewer crashed';
    return reason.split(/:\s|\.\s/)[0].replace(/\b[0-9a-f]{7,40}\b/g, '').trim().slice(0, 40);
  }

  return { median, lastAt, figuresOf, change, periodStart, previousWindow, costPieces, returnPieces, bucketsOf, outcomeOf, STUCK_MS, quietFor, mayBeStuck, causeOf };
})();
