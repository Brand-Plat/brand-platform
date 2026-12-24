// The watch page's script (T0-155): polls the local server and draws what it returns. Read-only; every value from
// the server goes into the page as text, never as markup.
const EVERY_MS = 3000;
const VIEWS = ['overview', 'runs', 'metrics', 'history'];
const TITLES = { overview: 'Overview', runs: 'Runs', metrics: 'Metrics', history: 'History' };
const $ = (id) => document.getElementById(id);
let state = null;
// the run the Runs tab shows: an open run by its task, or any run by its run id (History opens past runs) (T0-155)
let selected = decodeURIComponent(location.hash.slice(1)) || null;
const runOf = (key) => state?.current.find((r) => r.task === key) ?? [...(state?.history ?? []), ...(state?.current ?? [])].find((r) => r.runId === key) ?? null;
/** The open run the Overview and its live feed follow: the selected one when it is open, else the one that needs you. (T0-155) */
const openFocus = () => state.current.find((r) => r.task === selected) ?? state.current.find((r) => r.needsFounder || r.phase === 'running') ?? state.current[0] ?? null;
let view = 'overview';

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return node;
}

const usd = (n) => (n == null ? '—' : `$${Number(n).toFixed(2)}`);
const duration = (ms) => {
  const s = Math.round(Number(ms || 0) / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  return m < 60 ? `${m}m ${s % 60}s` : `${Math.floor(m / 60)}h ${m % 60}m`;
};
const clock = (iso) => (iso ? new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }) : '');
const when = (iso) => (iso ? new Date(iso).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }) : '—');
const ago = (iso) => {
  if (!iso) return '';
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m` : s < 86400 ? `${Math.floor(s / 3600)}h` : `${Math.floor(s / 86400)}d`;
};
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// a state's flag: the reference's flag presets (strong, sale, subtle, default) and its brand colour for "your turn"
const PHASE_FLAG = { running: ['run', 'Running'], waiting: ['brand', 'Waiting for you'], done: ['strong', 'Merged'], stopped: ['sale', 'Stopped'], interrupted: ['sale', 'Interrupted'] };
// a founder stop's reason reads "gate_name: the question"; the name goes in labels, the question in its own block
const gateName = (r) => (r.gate || r.stage || '').split(':')[0].trim();
const gateQuestion = (r) => {
  const g = r.gate || '';
  const i = g.indexOf(':');
  return i > 0 ? g.slice(i + 1).trim() : '';
};
const stageIndex = (r) => Math.max(1, r.stages.findIndex((s) => s.name === r.stage) + 1);
const progress = (r) => el('span', { class: 'progress', 'aria-hidden': 'true' }, ...r.stages.map((s) => el('span', { class: `is-${s.state}`, title: `${s.name}: ${s.state}` })));
const flag = (kind, label) => el('span', { class: `flag${kind ? ` flag--${kind}` : ''}`, text: label });
const phaseFlag = (r) => {
  const [kind, label] = PHASE_FLAG[r.phase] ?? ['subtle', r.phase];
  return flag(kind, r.phase === 'waiting' && !r.needsFounder ? 'Waiting' : label);
};

async function copy(text, button) {
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = 'Copied';
  } catch {
    button.textContent = 'Select and copy';
  }
  setTimeout(() => (button.textContent = 'Copy command'), 1600);
}



const NS = 'http://www.w3.org/2000/svg';
// An icon is an SVG file in watch/icons drawn as a mask, so it takes the text colour around it.
const icon = (name) => {
  const n = el('span', { class: 'icon', 'aria-hidden': 'true' });
  n.style.setProperty('--icon', `url("/icons/${name}.svg")`);
  return n;
};
const chevron = () => icon('chevron-down');
const svgEl = (tag, attrs = {}, text) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  if (text !== undefined) n.textContent = text;
  return n;
};
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0;
};
const niceMax = (v) => {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((m) => m >= v);
};
const tooltip = () => $('tooltip');
function hover(node, parts) {
  node.addEventListener('mousemove', (e) => {
    const t = tooltip();
    t.replaceChildren(...parts());
    t.hidden = false;
    t.style.left = `${Math.min(e.clientX + 14, window.innerWidth - t.offsetWidth - 8)}px`;
    t.style.top = `${e.clientY + 16}px`;
  });
  node.addEventListener('mouseleave', () => (tooltip().hidden = true));
}
// a hatched fill (white diagonals over a colour) and a fade to the baseline: the brief's bar texture
function hatchDefs(svg, id, colour, deep) {
  const defs = svgEl('defs');
  const grad = svgEl('linearGradient', { id: `${id}-fade`, x1: 0, y1: 0, x2: 0, y2: 1 });
  grad.append(svgEl('stop', { offset: '0', 'stop-color': deep }), svgEl('stop', { offset: '0.55', 'stop-color': colour }), svgEl('stop', { offset: '1', 'stop-color': colour, 'stop-opacity': '0.25' }));
  const solid = svgEl('linearGradient', { id: `${id}-solid`, x1: 0, y1: 0, x2: 1, y2: 1 });
  solid.append(svgEl('stop', { offset: '0', 'stop-color': colour }), svgEl('stop', { offset: '1', 'stop-color': deep }));
  // stripes only: drawn over a bar filled with the fade, so the gradient runs the bar's whole height
  const pat = svgEl('pattern', { id: `${id}-hatch`, width: 9, height: 9, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(40)' });
  pat.append(svgEl('line', { x1: 0, y1: 0, x2: 0, y2: 9, stroke: '#fff', 'stroke-width': 2.2, 'stroke-opacity': 0.8 }));
  const side = svgEl('linearGradient', { id: `${id}-side`, x1: 0, y1: 0, x2: 1, y2: 0 });
  side.append(svgEl('stop', { offset: '0', 'stop-color': colour, 'stop-opacity': '0.35' }), svgEl('stop', { offset: '1', 'stop-color': colour, 'stop-opacity': '0.08' }));
  const glow = svgEl('linearGradient', { id: `${id}-glow`, x1: 0, y1: 0, x2: 0, y2: 1 });
  glow.append(svgEl('stop', { offset: '0', 'stop-color': colour, 'stop-opacity': '0' }), svgEl('stop', { offset: '1', 'stop-color': colour, 'stop-opacity': '0.16' }));
  defs.append(grad, solid, pat, side, glow);
  svg.append(defs);
}

const allRuns = () => [...state.history, ...state.current].sort((a, b) => Date.parse(a.startedAt ?? a.updatedAt) - Date.parse(b.startedAt ?? b.updatedAt));

/* The Overview's period: Today, the last 7 or 30 days, or All. A run belongs to a period when it was active in it, its
   last record falling inside; the choice is a per-browser convenience, kept in localStorage when it can be. */
const PERIODS = [['today', 'Today'], ['7d', '7 days'], ['30d', '30 days'], ['all', 'All']];
const stored = (key, fallback) => {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
};
const store = (key, value) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // private windows and blocked storage: the choice lasts until the page closes
  }
};
let period = PERIODS.some(([id]) => id === stored('watch.period', 'all')) ? stored('watch.period', 'all') : 'all';
function periodStart(id, now = new Date()) {
  if (id === 'today') return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (id === '7d') return now.getTime() - 7 * 86400000;
  if (id === '30d') return now.getTime() - 30 * 86400000;
  return -Infinity;
}
const lastAt = (r) => Date.parse(r.updatedAt ?? r.startedAt) || 0;
const inPeriod = (r) => lastAt(r) >= periodStart(period);
/** The window just before the period picked, as long as it (yesterday for Today), and how to name it; null for All. (T0-155) */
function previousWindow(id, now = new Date()) {
  if (id === 'all') return null;
  const start = periodStart(id, now);
  const from = id === 'today' ? start - 86400000 : start - (now.getTime() - start);
  return { from, to: start, name: { today: 'yesterday', '7d': 'the 7 days before', '30d': 'the 30 days before' }[id] };
}
const previousRuns = () => {
  const w = previousWindow(period);
  return w ? allRuns().filter((r) => lastAt(r) >= w.from && lastAt(r) < w.to) : null;
};
/** The runs the Overview's cards show: the ones active in the period picked. */
const shownRuns = () => allRuns().filter(inPeriod);
function drawPeriod() {
  $('period').replaceChildren(...PERIODS.map(([id, name]) => el('button', {
    type: 'button', class: 'period__opt', role: 'radio', 'aria-checked': String(id === period),
    onclick: () => {
      period = id;
      store('watch.period', id);
      drawPeriod();
      draw();
    },
  }, name)));
  $('period').hidden = view !== 'overview' && view !== 'metrics';
}

/* Since you last looked: what changed between this browser's previous visit and now. A visit is stamped when the page
   is hidden or closed; the tab keeps the stamp it opened with in sessionStorage, so a reload does not reset the line. */
function sinceStart() {
  try {
    const kept = sessionStorage.getItem('watch.since');
    if (kept != null) return Number(kept) || 0;
    const last = Number(stored('watch.seen', '0')) || 0;
    sessionStorage.setItem('watch.since', String(last));
    return last;
  } catch {
    return Number(stored('watch.seen', '0')) || 0;
  }
}
const seenAt = sinceStart();
const stampSeen = () => store('watch.seen', String(Date.now()));
document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && stampSeen());
addEventListener('pagehide', stampSeen);
function sinceLine(runs, since) {
  const after = (st) => (Date.parse(st.at) || 0) > since;
  let spent = 0;
  let steps = 0;
  let stopped = 0;
  let merged = 0;
  let asked = 0;
  for (const r of runs) {
    for (const st of r.steps.filter(after)) {
      spent += st.costUsd ?? 0;
      if (st.step !== 'final' && st.stage !== 'end') steps += 1;
      if (st.stage === 'end') merged += 1;
      if (st.step === 'final' && st.outcome === 'stopped') stopped += 1;
      if (st.step === 'final' && st.outcome === 'waiting' && /founder/.test(st.reason ?? '')) asked += 1;
    }
  }
  const parts = [
    merged && `${merged} merged`,
    stopped && `${plural(stopped, 'run')} stopped`,
    asked && `${asked} ${asked === 1 ? 'question' : 'questions'} for you`,
    steps && plural(steps, 'step'),
    spent > 0 && `${usd(spent)} spent`,
  ].filter(Boolean);
  return { parts, any: parts.length > 0 };
}
function drawSince() {
  const host = $('since');
  host.hidden = !seenAt;
  if (!seenAt) return;
  const when = new Date(seenAt);
  const day = new Date().toDateString() === when.toDateString() ? '' : `${when.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}, `;
  const stamp = `${day}${clock(when.toISOString()).slice(0, 5)}`;
  const { parts, any } = sinceLine(allRuns(), seenAt);
  host.replaceChildren(el('span', { class: 'since__label', text: `Since ${stamp}` }), any ? parts.join(' · ') : 'nothing new');
}

/* Needs you: a button in the header, only while a run waits for the founder. It opens the question each run asked and
   the command that answers it, with a button to copy the command. */
/* A run that says it is running but whose agents have written nothing for this long may be stuck: a hung agent looks (T0-155)
   the same as a busy one until then. Its agents' newest session-file write is the sign of life, or its newest step. */
const STUCK_MS = 20 * 60000;
const quietFor = (r) => Date.now() - Math.max(Date.parse(r.activityAt ?? '') || 0, Date.parse(r.updatedAt ?? '') || 0);
const stuckRuns = (runs) => runs.filter((r) => r.phase === 'running' && quietFor(r) > STUCK_MS);

function drawAsks(runs) {
  const asks = runs.filter((r) => r.needsFounder);
  const stuck = stuckRuns(runs);
  const n = asks.length + stuck.length;
  $('asks').hidden = n === 0;
  $('asks').classList.toggle('asks--stuck', asks.length === 0 && stuck.length > 0);
  if (!n) return closeAsks();
  $('asks-text').textContent = n > 1 ? `${n} runs need you` : asks.length ? `${asks[0].task} waits for you` : `${stuck[0].task} may be stuck`;
  if (unchanged('asks', JSON.stringify([asks.map((r) => [r.task, r.command, r.steps.at(-1)?.reason]), stuck.map((r) => [r.task, Math.floor(quietFor(r) / 60000)])]))) return;
  // a gate can offer more than one answer ("approve X, or revise X ..."): one row and one Copy button each (T0-155)
  const commandRow = (command) => {
    const copy = el('button', { type: 'button', class: 'asks__copy', text: 'Copy', 'aria-label': `Copy ${command}` });
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(command);
        copy.textContent = 'Copied';
      } catch {
        copy.textContent = 'Select and copy';
      }
      setTimeout(() => (copy.textContent = 'Copy'), 1600);
    });
    return el('div', { class: 'asks__cmd' }, el('code', { text: command }), copy);
  };
  $('asks-panel').replaceChildren(
    ...asks.map((r) => {
      const reason = String(r.steps.at(-1)?.reason ?? '').replace(/^waiting for the founder at [\w-]+:?\s*/, '');
      return el('section', { class: 'asks__item' },
        el('p', { class: 'asks__task' }, el('b', { text: r.task }), ` at ${r.gate || r.stage}`),
        reason ? el('p', { class: 'asks__q', text: reason }) : null,
        ...String(r.command).split(/,\s*or\s+/).filter(Boolean).map(commandRow));
    }),
    ...stuck.map((r) => el('section', { class: 'asks__item asks__item--stuck' },
      el('p', { class: 'asks__task' }, el('b', { text: r.task }), ` at ${r.stage}, may be stuck`),
      el('p', { class: 'asks__q', text: `It says it is running, but its agents have written nothing for ${duration(quietFor(r))}. The builder's session id is in the pending list; to stop the run and start it again:` }),
      ...['pnpm factory pending', `pnpm factory stop ${r.task}`, `pnpm factory run ${r.task}`].map(commandRow))),
  );
}
function closeAsks() {
  $('asks-panel').hidden = true;
  $('asks-btn').setAttribute('aria-expanded', 'false');
}
$('asks-btn').addEventListener('click', () => {
  const open = $('asks-panel').hidden;
  $('asks-panel').hidden = !open;
  $('asks-btn').setAttribute('aria-expanded', String(open));
});
document.addEventListener('keydown', (e) => e.key === 'Escape' && closeAsks());
document.addEventListener('click', (e) => !$('asks').contains(e.target) && closeAsks());
const FALLBACK_STAGES = ['plan', 'implement', 'verify', 'audit-tests', 'e2e', 'review', 'publish', 'merge', 'handoff'];

// Pipeline: how many runs reached each stage, in the blueprint's order. A run counts at a stage it entered, not
// at every stage before its furthest one, so runs from before the order changed (FD-005) count where they were.
function drawFunnel(focus) {
  const runs = shownRuns();
  const names = (state.current[0] ?? state.history[0])?.stages?.map((s) => s.name) ?? FALLBACK_STAGES;
  const entered = (r, name) => r.merged || r.stage === name || r.steps.some((s) => s.stage === name);
  const reached = names.map((name) => runs.filter((r) => entered(r, name)).length);
  const focusIndex = focus ? names.indexOf(focus.stage) : -1;
  const v = reached[focusIndex];
  const prev = focusIndex > 0 ? reached[focusIndex - 1] : runs.length;
  bandChart($('funnel'), {
    id: 'fn',
    label: `Runs that reached each stage: ${names.map((n, i) => `${n} ${reached[i]}`).join(', ')}`,
    max: Math.max(1, runs.length),
    axis: (n) => String(n),
    integer: true,
    focus: focusIndex,
    cols: names.map((name, i) => ({
      label: name,
      value: reached[i],
      display: String(reached[i]),
      tip: () => [el('strong', { text: name }), el('br'), `${plural(reached[i], 'run')} reached it · ${runs.length ? Math.round((reached[i] / runs.length) * 100) : 0}% of runs`, el('br'), i ? `${Math.max(0, reached[i - 1] - reached[i])} fewer than ${names[i - 1]}` : `${runs.length - reached[i]} never started`],
    })),
    pill: focusIndex >= 0 ? [el('b', { text: focus.task }), ` at ${focus.stage}`, el('i', { text: '|' }), el('b', { text: String(v) }), ` of ${runs.length} runs got here`, el('i', { text: '|' }), 'lost ', el('b', { text: String(Math.max(0, prev - v)) })] : null,
  });
}

// The banded chart the pipeline uses, for any one series over named columns: each column has its label and
// value on top, a hatched bar that fades to the baseline and a slanted step down to the next column. The focus
// column is solid with a light glow behind it and carries a pill; an optional dashed median crosses the bands.
function bandChart(host, { id, label, cols, max: given, axis, integer, focus = -1, pill, median: med, height = 300 }) {
  if (!cols.length) return host.replaceChildren(el('p', { class: 'chart-empty', text: 'No run yet.' }));
  const W = Math.max(420, host.clientWidth || 800);
  const H = height;
  const left = 44;
  const top = 92;
  const base = H - 4;
  const cw = (W - left) / cols.length;
  const slant = Math.min(16, cw * 0.18);
  const raw = Math.max(...cols.map((c) => c.value), med ?? 0);
  const max = given ?? (integer ? Math.max(1, Math.ceil(raw / 4)) * 4 : niceMax(raw));
  const y = (v) => base - (v / max) * (base - top);
  const svg = svgEl('svg', { class: 'band', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': label });
  hatchDefs(svg, id, '#2f6bff', '#1f3fd6');
  const tick = integer ? Math.max(1, Math.ceil(max / 4)) : niceMax(max / 5);
  // the median's label sits over the axis, so a tick close to it gives way
  for (let v = 0; v <= max + 1e-9; v += tick) if (med === undefined || Math.abs(y(v) - y(med)) > 14) svg.append(svgEl('text', { class: 'axis', x: 0, y: y(v) + 4 }, axis(v)));
  const room = Math.max(3, Math.floor((cw - 16) / 6.6));
  const cut = (s) => (s.length > room ? `${s.slice(0, room - 1)}…` : s);
  cols.forEach((c, i) => {
    const x = left + cw * i;
    const g = svgEl('g', { class: i === focus ? 'is-focus' : '' });
    if (i === focus) g.append(svgEl('rect', { x, y: 0, width: cw, height: base, fill: `url(#${id}-glow)` }));
    g.append(svgEl('line', { class: 'col-line', x1: x, x2: x, y1: 0, y2: base }));
    g.append(svgEl('text', { class: 'col-label', x: x + 10, y: 18 }, cut(c.label)));
    g.append(svgEl('text', { class: 'col-value', x: x + 10, y: 50 }, cut(c.display)));
    const yt = y(c.value);
    const w = cw - slant;
    if (c.value > 0) {
      g.append(svgEl('rect', { x, y: yt, width: w, height: base - yt, fill: i === focus ? `url(#${id}-solid)` : `url(#${id}-fade)` }));
      if (i !== focus) g.append(svgEl('rect', { x, y: yt, width: w, height: base - yt, fill: `url(#${id}-hatch)` }));
      g.append(svgEl('rect', { class: 'cap', x: x + w / 2 - 12, y: yt - 14, width: 24, height: 5, rx: 2.5 }));
      const next = cols[i + 1];
      if (next) g.append(svgEl('path', { d: `M${x + w},${yt} L${x + cw},${y(next.value)} L${x + cw},${base} L${x + w},${base} Z`, fill: `url(#${id}-side)` }));
    }
    const hit = svgEl('rect', { class: 'hit', x, y: 0, width: cw, height: base });
    hover(hit, c.tip);
    g.append(hit);
    svg.append(g);
  });
  const nodes = [svg];
  if (med !== undefined) {
    svg.append(svgEl('line', { class: 'median', x1: left, x2: W, y1: y(med), y2: y(med) }));
    const m = el('span', { class: 'band-median' }, 'Median ', el('b', { text: axis(med, true) }));
    m.style.top = `${y(med)}px`;
    nodes.push(m);
  }
  if (pill && focus >= 0) {
    const tip = el('div', { class: 'funnel-tip' }, ...pill);
    const cx = left + cw * focus + (cw - slant) / 2;
    tip.style.left = `${Math.min(Math.max(cx, 170), W - 170)}px`;
    tip.style.top = `${Math.min(y(cols[focus].value), base - 30) - 18}px`;
    nodes.push(tip);
  }
  host.replaceChildren(...nodes);
}

// The floating dock: information only. The factory mark, the open runs, how many are running and what the open runs
// have cost, then the activity light (dot-flow.js): a dot animation and a word for what the factory is doing.
const ACTIVITY = { plan: ['Planning', 'orbit'], implement: ['Implementing', 'sweep'], verify: ['Verifying', 'fill'], publish: ['Publishing', 'rise'], 'audit-tests': ['Auditing tests', 'scan'], review: ['Reviewing', 'scan'], e2e: ['Testing', 'fill'], merge: ['Merging', 'rise'], handoff: ['Handing off', 'rise'] };
let dockFlow = null;
function activityItems(runs) {
  const P = DotFlow.patterns;
  const items = runs.some((r) => r.needsFounder) ? [{ title: 'Waiting for you', frames: P.pulse, duration: 130, repeat: 2, tone: 'ask' }] : [];
  // one word per thing being done: two runs verifying show Verifying once
  for (const r of runs.filter((x) => x.phase === 'running')) {
    const [title, pattern] = ACTIVITY[r.stages.find((s) => s.state === 'active')?.name] ?? ['Working', 'sweep'];
    if (!items.some((i) => i.title === title)) items.push({ title, frames: P[pattern], duration: 140, repeat: 2 });
  }
  return items.length ? items : [{ title: 'Idle', frames: P.breathe, duration: 260, repeat: 2 }];
}
function drawStrip(runs) {
  const seg = (text) => el('span', { class: 'dock__seg', text });
  const running = runs.filter((r) => r.phase === 'running').length;
  const open = runs.reduce((n, r) => n + (r.costUsd ?? 0), 0);
  let light = null;
  if (window.DotFlow) {
    dockFlow ??= DotFlow.mount();
    dockFlow.setItems(activityItems(runs));
    // a segment like the others, so it has their height
    light = el('div', { class: 'dock__seg dock__light' }, dockFlow.el);
  }
  $('strip').replaceChildren(
    el('span', { class: 'dock__mark', 'aria-hidden': 'true' }, icon('factory-icon')),
    el('div', { class: 'dock__group' }, seg(runs.length ? `${plural(runs.length, 'run')} open` : 'No run open'), seg(`${running} running`), seg(`${usd(open)} in open runs`), light),
  );
}

// Total cost, split by stage: the three costliest stages, as hatched bars on the validated hue order.
function drawCost(runs) {
  // the period's runs added up: each run's cost already holds its steps, a launch waiting at a gate and its graders
  const total = runs.reduce((a, r) => a + (r.costUsd ?? 0), 0);
  const merged = runs.filter((r) => r.merged).length;
  $('cost-total').textContent = usd(total);
  const open = state.current.reduce((n, r) => n + (r.costUsd ?? 0), 0);
  $('cost-pill').hidden = open <= 0;
  $('cost-pill').replaceChildren(el('span', { class: 'pill__dot', 'aria-hidden': 'true' }), `${usd(open)} in open runs`);
  $('cost-note').textContent = !runs.length ? 'No run in this period' : merged ? `${usd(total / merged)} per merged pull request, ${merged} of ${plural(runs.length, 'run')} merged` : `${merged} of ${plural(runs.length, 'run')} merged, so no cost per merged pull request yet`;
}

// Charts with one mark per run show the newest runs that fit; the rest are counted, never squeezed.
const PER_RUN_MAX = 12;
function newest(runs, fit) {
  const n = Math.max(1, Math.min(fit, runs.length));
  return { shown: runs.slice(-n), hidden: runs.length - n };
}
const earlier = (hidden) => (hidden ? `${hidden} earlier ${hidden === 1 ? 'run' : 'runs'} not shown` : '');

// Cost per run as a step line with a hatched wash below it; the costliest run carries a pill.
function drawStep(every) {
  const host = $('chart-step');
  const costs = every.map((r) => r.costUsd ?? 0);
  $('step-aside').replaceChildren(el('span', { class: 'aside__label', text: 'median' }), el('b', { class: 'aside__value', text: every.length ? usd(median(costs)) : '—' }));
  if (!every.length) return host.replaceChildren(el('p', { class: 'chart-empty', text: 'No run yet.' }));
  const W = Math.max(260, host.clientWidth || 360);
  const { shown: runs, hidden } = newest(every, Math.floor(W / 34));
  const H = 168;
  const pad = { top: 40, bottom: 26, left: 2, right: 2 };
  const vals = runs.map((r) => r.costUsd ?? 0);
  const max = niceMax(Math.max(...vals)) * 1.05;
  const step = (W - pad.left - pad.right) / runs.length;
  const y = (v) => H - pad.bottom - (v / max) * (H - pad.top - pad.bottom);
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Cost per run: ${runs.map((r, i) => `${r.task} ${usd(vals[i])}`).join(', ')}` });
  let d = '';
  runs.forEach((r, i) => {
    const x0 = pad.left + step * i;
    const x1 = x0 + step;
    const yv = y(vals[i]);
    d += i ? ` L${x0},${yv} L${x1},${yv}` : `M${x0},${yv} L${x1},${yv}`;
    for (let x = x0 + 3; x < x1 - 1; x += 6) svg.append(svgEl('line', { class: 'step-hatch', x1: x, x2: x, y1: yv + 4, y2: H - pad.bottom }));
    const hit = svgEl('rect', { class: 'hit', x: x0, y: 0, width: step, height: H - pad.bottom });
    hover(hit, () => [el('strong', { text: `${r.task} · run ${r.runId.slice(0, 8)}` }), el('br'), `${usd(vals[i])} · ${duration(r.agentMs)} agent time`]);
    svg.append(hit);
    svg.append(svgEl('text', { class: 'axis-text', x: x0 + step / 2, y: H - 6, 'text-anchor': 'middle' }, r.task.replace(/^T0-/, '')));
  });
  svg.append(svgEl('line', { class: 'baseline', x1: pad.left, x2: W - pad.right, y1: H - pad.bottom, y2: H - pad.bottom }));
  svg.append(svgEl('path', { class: 'step-line', d }));
  const peak = vals.indexOf(Math.max(...vals));
  const px = pad.left + step * peak + step / 2;
  svg.append(svgEl('circle', { class: 'peak-dot', cx: px, cy: y(vals[peak]), r: 4.5 }));
  const pill = el('span', { class: 'chart-pill', text: usd(vals[peak]) });
  pill.style.left = `${(px / W) * 100}%`;
  pill.style.top = `${y(vals[peak])}px`;
  host.replaceChildren(svg, pill, hidden ? el('p', { class: 'chart-more', text: earlier(hidden) }) : '');
}

// A dot card: a big figure, one column of dots per run (two dots wide, at most 16), the peak run in the strong
// shade. Counts up to 16 show one dot each; larger values are scaled to the tallest run so no column is cut off.
// Only the newest runs that fit the card are drawn; the earlier ones are counted below the columns.
const DOTS_MAX = 16;
function drawDots(id, every, { value, total, side, sideLabel, tone, show = String }) {
  const host = $(id);
  host.closest('.card').querySelector('.card__aside').replaceChildren(el('span', { class: 'aside__label', text: sideLabel }), el('b', { class: 'aside__value', text: side }));
  if (unchanged(id, `${host.clientWidth}|${total}|${every.map((r) => `${r.runId}:${value(r)}`).join(',')}`)) return;
  // lay out the figure and an empty column area first, then fit as many runs as that area holds
  const big = el('span', { class: 'dots-big', text: String(total) });
  const wrap = el('span', { class: `dots-wrap${tone ? ` dots--${tone}` : ''}` });
  host.replaceChildren(big, wrap);
  const { shown: runs, hidden } = newest(every, Math.floor((wrap.clientWidth + 10) / 31));
  const vals = runs.map(value);
  const peak = Math.max(0, ...vals);
  const peakAt = vals.indexOf(peak);
  const dotsFor = (v) => (v <= 0 ? 1 : peak <= DOTS_MAX ? v : Math.max(1, Math.round((v / peak) * DOTS_MAX)));
  const cols = runs.map((r, i) => {
    const isPeak = i === peakAt && peak > 0;
    const dots = el('span', { class: 'dots-col' }, ...Array.from({ length: dotsFor(vals[i]) }, (_, k) => {
      const d = el('span');
      // each dot rises in after the one below it
      d.style.setProperty('--k', String(Math.floor(k / 2)));
      return d;
    }));
    const col = el(
      'span',
      { class: `dots-colwrap${isPeak ? ' is-peak' : ''}${vals[i] === 0 ? ' is-zero' : ''}`, tabindex: '0', 'aria-label': `${r.task}: ${show(vals[i])}` },
      isPeak ? el('span', { class: 'dots-pill' }, 'Most ', el('b', { text: r.task })) : null,
      dots,
    );
    hover(col, () => [el('strong', { text: `${r.task} · run ${r.runId.slice(0, 8)}` }), el('br'), show(vals[i])]);
    return col;
  });
  wrap.replaceChildren(...cols, hidden ? el('span', { class: 'dots-more', text: earlier(hidden) }) : '');
}

// A card redraws only when what it shows changes, so the 3-second refresh never restarts its animation.
const drawn = {};
const unchanged = (id, key) => {
  if (drawn[id] === key) return true;
  drawn[id] = key;
  return false;
};
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Agent time: the Peak Chart (peak-chart.js) fed minutes per run, oldest first. Its period menu narrows the
// series to the newest runs, which morphs the line. It is mounted once and fed new props after that; only a new
// size remounts it, because the component paints its glow for one size.
let peak = null;
let peakPeriod = 'All runs';
function drawAgentTime(every) {
  const host = $('peak-time');
  if (!window.PeakChart || !host.clientWidth) return;
  // the card takes its cell's box, the same box the Live run card fills beside it
  const width = Math.max(220, Math.floor(host.clientWidth));
  const height = Math.max(240, Math.floor(host.clientHeight));
  const periods = ['All runs', ...(every.length > 10 ? ['Last 10'] : []), ...(every.length > 5 ? ['Last 5'] : [])];
  if (!periods.includes(peakPeriod)) peakPeriod = 'All runs';
  const runs = peakPeriod === 'Last 10' ? every.slice(-10) : peakPeriod === 'Last 5' ? every.slice(-5) : every;
  const mins = runs.map((r) => (r.agentMs ?? 0) / 60000);
  const longest = runs.reduce((a, r) => ((r.agentMs ?? 0) > (a?.agentMs ?? -1) ? r : a), null);
  const props = {
    data: mins.length ? mins : [0, 0],
    labels: runs.map((r) => `${r.task} · run ${r.runId.slice(0, 4)}`),
    value: Math.round(median(mins) || 0),
    valueSuffix: 'm',
    decimals: 0,
    title: 'Median agent time',
    caption: longest ? `Longest ${duration(longest.agentMs)}, ${longest.task}` : 'No run yet',
    updatedText: `${plural(runs.length, 'run')} · ${duration(runs.reduce((a, r) => a + (r.agentMs ?? 0), 0))}`,
    trend: 'none',
    periods,
    period: peakPeriod,
    onPeriodChange: (p) => {
      peakPeriod = p;
      drawAgentTime(shownRuns());
    },
    formatValue: (v) => `${Math.round(v)}m`,
    // the Pipeline chart's blue over the top of the card, the dark field below it
    flip: true,
    wash: '#2f6bff',
    font: '"Inter", sans-serif',
  };
  if (peak && peak.width === width && peak.height === height) return peak.update(props);
  peak?.destroy();
  // the corners of the Live run card beside it, the size of the Steps number, the site's control corners
  const radius = parseFloat(getComputedStyle($('glow')).borderTopLeftRadius) || 22;
  const valueSize = parseFloat(getComputedStyle(document.querySelector('.dots-big') ?? document.body).fontSize) || 128;
  const controlRadius = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--radius-control')) || 12;
  peak = PeakChart.mount(host, { ...props, width, height, radius, valueSize, valueGradient: ['#ffffff', 'field'], controlRadius });
}

// The Live run card is painted with the Peak Chart's own field, by the chart's code at the same size and corners,
// unflipped and without the wash: the long dark field with the thin blue rim along the bottom, as the chart was
// before it was flipped.
let glowField = null;
function glowFieldFor(card) {
  if (!window.PeakChart) return null;
  const width = Math.round(card.clientWidth);
  const height = Math.round(card.clientHeight);
  if (!width || !height) return null;
  const key = `${width}x${height}`;
  if (glowField?.key === key) return glowField.canvas;
  const radius = parseFloat(getComputedStyle(card).borderTopLeftRadius) || 22;
  const { canvas } = PeakChart.paintField({ width, height, radius, flip: false });
  canvas.className = 'glow__field';
  canvas.setAttribute('aria-hidden', 'true');
  glowField = { key, canvas };
  return canvas;
}

// The gradient card: the run in focus, its stage and what it has cost.
// How long the factory has been idle: since the last run's last record. The card redraws every refresh, so it counts.
function idleFor() {
  const last = Math.max(0, ...allRuns().map((r) => Date.parse(r.updatedAt ?? r.startedAt) || 0));
  return last ? `Idle · ${duration(Date.now() - last)}` : 'Idle · no run yet';
}

function drawGlow(r) {
  const card = $('glow');
  const field = glowFieldFor(card);
  if (!r) {
    card.replaceChildren(
      field ?? '',
      el('span', { class: 'glow__since', text: idleFor() }),
      el('div', { class: 'glow__body' }, el('span', { class: 'glow__big', text: 'Idle' }), el('h2', { class: 'glow__head', id: 'glow-title', text: 'No run is open.' }), el('p', { class: 'glow__text', text: 'Start one with pnpm factory run <task>.' })),
      el('span'),
    );
    return;
  }
  const i = stageIndex(r);
  const pct = Math.round(((r.stages.filter((s) => s.state === 'passed').length) / r.stages.length) * 100);
  const doing = r.needsFounder ? `waits for you at ${gateName(r)}` : r.phase === 'running' ? `is at ${r.stage}` : `${r.phase} at ${r.stage}`;
  card.replaceChildren(
    field ?? '',
    el('span', { class: 'glow__since', text: `${r.needsFounder ? 'Waiting for you' : 'Running'} · ${duration(Date.now() - (Date.parse(r.startedAt) || Date.now()))}` }),
    el(
      'div',
      { class: 'glow__body' },
      el('span', { class: 'glow__big', text: `${pct}%` }),
      el('h2', { class: 'glow__head', id: 'glow-title', text: `${r.task} ${doing}, stage ${i} of ${r.stages.length}.` }),
      el('p', { class: 'glow__text', text: `${r.title || r.branch}. ${usd(r.costUsd)} and ${duration(r.agentMs)} of agent time so far${r.returns ? `, ${plural(r.returns, 'return')}` : ''}.` }),
      r.needsFounder && gateQuestion(r) ? el('p', { class: 'glow__q', text: gateQuestion(r) }) : null,
    ),
    el('span', { class: 'glow__bars', 'aria-hidden': 'true' }, ...r.stages.map((s) => el('span', { class: `is-${s.state}` }))),
  );
}

/** The stage wheel: where the money goes. One wedge per stage in blueprint order, sized by what every run's agent
 *  launches cost there: every step, including one that ended by asking the founder, and a launch still waiting at a
 *  gate. The graders that score a run belong to no stage, so the wedges and the graders together make Total cost. The
 *  corners name the costliest stage and what repeat visits cost, a repeat being a step in a stage its run had already
 *  passed through, which is what a return sends the work back to do. */
let wheel = null;
function wheelStat(label, value, note) {
  return el('div', { class: 'sky-stat' },
    el('p', { class: 'sky-stat__label', text: label }),
    el('p', { class: 'sky-stat__value' }, el('span', { class: 'sky-stat__num', text: value })),
    el('p', { class: 'sky-stat__note', text: note }));
}
function stageCosts(every, names) {
  const cost = new Map(names.map((n) => [n, { usd: 0, steps: 0 }]));
  let repeatUsd = 0;
  let repeats = 0;
  let graderUsd = 0;
  for (const r of every) {
    // a visit is the steps a run took in one stage in a row, a pause for the founder included; a repeat visit is one to
    // a stage the run had already left, and everything spent in it counts as spent on returns
    const seen = new Set();
    let here = null;
    let repeat = false;
    for (const st of r.steps) {
      const c = st.costUsd ?? 0;
      const row = cost.get(st.stage);
      if (row) row.usd += c;
      if (st.stage !== here) {
        if (here) seen.add(here);
        here = st.stage;
        repeat = seen.has(here);
      }
      if (st.step !== 'final' && row) row.steps += 1;
      if (!repeat) continue;
      repeatUsd += c;
      if (st.step !== 'final') repeats += 1;
    }
    const row = r.pending && cost.get(r.pending.stage);
    if (row) row.usd += r.pending.costUsd;
    graderUsd += r.graderUsd ?? 0;
  }
  return { cost, repeatUsd, repeats, graderUsd };
}
function drawWheel(every) {
  const names = (state.current[0] ?? state.history[0])?.stages?.map((st) => st.name) ?? FALLBACK_STAGES;
  const { cost, repeatUsd, repeats } = stageCosts(every, names);
  const short = (n) => (n > 0 && n < 10 ? `$${n.toFixed(2)}` : `$${Math.round(n)}`);
  const segs = names.map((name) => {
    const { usd: c, steps } = cost.get(name);
    return { id: name, label: name, value: Math.round(c * 100), display: short(c), note: `${usd(c)} over ${plural(steps, 'step')}` };
  });
  const top = segs.reduce((a, b) => (b.value > a.value ? b : a), segs[0]);
  $('wheel-top').replaceChildren(wheelStat('Costliest stage', top?.value ? usd(top.value / 100) : '—', top?.value ? top.label : 'no cost yet'));
  $('wheel-foot').replaceChildren(wheelStat('Spent on returns', usd(repeatUsd), `${plural(repeats, 'repeat step')}`));
  wheel ??= window.Wheel.mount($('wheel'));
  wheel.setData(segs, 'Cost by stage');
}

/** The activity skyline: every run's agent steps, by the hour, six hours or day of the period picked. */
let skyline = null;
function drawSkyline(every) {
  skyline ??= window.Skyline.mount($('skyline'));
  skyline.setData(every.flatMap((r) => r.steps.map((s) => s.at)), new Date());
}

function drawOverview(runs) {
  const focus = openFocus();
  const every = shownRuns();
  drawFunnel(focus);
  drawCost(every);
  drawStep(every);
  const steps = every.map((r) => r.steps.length);
  drawDots('dots-steps', every, { value: (r) => r.steps.length, total: steps.reduce((a, b) => a + b, 0), sideLabel: 'median per run', side: String(median(steps)), show: (v) => plural(v, 'step') });
  const returns = every.reduce((a, r) => a + (r.returns ?? 0), 0);
  const founderStops = every.reduce((a, r) => a + r.steps.filter((st) => st.step === 'final' && st.outcome === 'waiting' && /founder/.test(st.reason ?? '')).length, 0);
  drawDots('dots-returns', every, { value: (r) => r.returns ?? 0, total: returns, sideLabel: 'founder stops', side: String(founderStops), tone: 'blue', show: (v) => plural(v, 'return') });
  drawGlow(focus);
  // last, once the cards beside it have their content: the chart is painted for its cell's final size
  drawAgentTime(every);
  // the contributions graph always shows its whole year
  drawSkyline(allRuns());
  drawWheel(every);
}

// The Metrics tiles (metric-tiles.js) in the page's own white cells and ink. Each bottom visual shows
// the newest runs that fit its 15 slots, oldest first; values are scaled to the busiest run so the tallest is full.
const TILE_SLOTS = 15;
let metricTiles = null;
function perRun(runs, value) {
  const vals = runs.slice(-TILE_SLOTS).map(value);
  const top = Math.max(...vals, 0);
  return vals.map((v) => (top ? v / top : 0));
}
/** The Metrics tab's figures over a list of runs: the same sums pnpm factory:metrics makes over all of them. (T0-155) */
function figuresOf(runs) {
  const tk = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  for (const r of runs) for (const part of [...r.steps.map((st) => st.tokens), r.graderTokens]) for (const k of Object.keys(tk)) tk[k] += part?.[k] ?? 0;
  const costUsd = runs.reduce((a, r) => a + (r.costUsd ?? 0), 0);
  const merged = runs.filter((r) => r.merged).length;
  return {
    runs: runs.length,
    costUsd,
    merged,
    costPerMergedUsd: merged ? costUsd / merged : null,
    medianAgentMs: median(runs.map((r) => r.agentMs ?? 0)),
    agentSteps: runs.reduce((a, r) => a + r.steps.filter((st) => st.ms > 0 || st.costUsd > 0).length + (r.pending ? 1 : 0), 0),
    returns: runs.reduce((a, r) => a + (r.returns ?? 0), 0),
    founderStops: runs.reduce((a, r) => a + r.steps.filter((st) => st.step === 'final' && st.outcome === 'waiting' && /founder/.test(st.reason ?? '')).length, 0),
    tokens: tk,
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
function drawMetrics() {
  if (!window.MetricTiles) return;
  const runs = shownRuns();
  const t = figuresOf(runs);
  const before = previousRuns();
  const p = before ? figuresOf(before) : null;
  const was = previousWindow(period)?.name;
  // the base line of a tile, then how it moved against the window before (T0-155)
  const sub = (base, now, then) => [base, p ? change(now, then, was) : ''].filter(Boolean).join(' · ');
  const v = state.reverts;
  const tk = t.tokens;
  const tokens = tk.input + tk.output + tk.cacheRead + tk.cacheWrite;
  const tokensBefore = p ? Object.values(p.tokens).reduce((a, b) => a + b, 0) : null;
  const span = runs.length ? [runs[Math.max(0, runs.length - TILE_SLOTS)].task, runs[runs.length - 1].task] : ['', ''];
  const minutes = Math.round((t.medianAgentMs ?? 0) / 60000);
  const tiles = [
    { title: 'Cost per merge', subtitle: t.costPerMergedUsd == null ? 'nothing merged yet' : sub('per merged pull request', t.costPerMergedUsd, p?.costPerMergedUsd ?? null), value: t.costPerMergedUsd == null ? '-' : t.costPerMergedUsd.toFixed(2), prefix: t.costPerMergedUsd == null ? '' : '$', unit: 'per merge', icon: 'spark', visual: { type: 'steps', data: perRun(runs, (r) => r.costUsd ?? 0), labels: span } },
    { title: 'Merged', subtitle: sub(`of ${plural(t.runs, 'run')}`, t.merged, p?.merged), value: t.merged, unit: `of ${t.runs}`, icon: 'bolt', visual: { type: 'slider', value: t.runs ? t.merged / t.runs : 0, mode: 'fill', labels: ['none', 'all'] } },
    { title: 'Total cost', subtitle: sub(plural(t.agentSteps, 'agent launch', 'agent launches'), t.costUsd, p?.costUsd), value: (t.costUsd ?? 0).toFixed(2), prefix: '$', unit: 'spent', icon: 'flame', visual: { type: 'rise', value: 1, labels: span } },
    { title: 'Agent time', subtitle: sub('median per run', t.medianAgentMs, p?.medianAgentMs), value: `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`, unit: 'hours', icon: 'clock', visual: { type: 'dots', data: perRun(runs, (r) => r.agentMs ?? 0), labels: span } },
    { title: 'Returns', subtitle: sub('sent back to a stage', t.returns, p?.returns), value: t.returns, unit: 'total', icon: 'pulse', visual: { type: 'dots', data: perRun(runs, (r) => r.returns ?? 0), labels: span } },
    { title: 'Founder stops', subtitle: sub('waited for you', t.founderStops, p?.founderStops), value: t.founderStops, unit: 'total', icon: 'heart', visual: { type: 'steps', data: perRun(runs, (r) => r.steps.filter((s) => s.outcome === 'waiting').length), labels: span } },
    { title: 'Tokens', subtitle: sub(`${tk.output.toLocaleString()} output`, tokens, tokensBefore), value: tokens >= 1e6 ? (tokens / 1e6).toFixed(1) : (tokens / 1e3).toFixed(1), suffix: tokens >= 1e6 ? 'M' : 'k', unit: 'tokens', icon: 'battery', visual: { type: 'slider', value: tokens ? tk.cacheRead / tokens : 0, mode: 'glow', labels: ['fresh', 'cached'] } },
    { title: 'Revert rate', subtitle: v ? `${v.reverts} of ${v.commits} commits, ${v.days} days` : 'no history', value: v ? (v.rate * 100).toFixed(1) : '-', suffix: v ? '%' : '', unit: 'reverted', icon: 'drop', visual: { type: 'slider', value: v ? v.rate : 0, mode: 'fill', labels: ['0%', '100%'] } },
  ];
  // built once, then updated in place, so a refresh counts from the old figure instead of replaying the intro
  if (unchanged('tiles', JSON.stringify(tiles)) && metricTiles) return;
  if (metricTiles) return tiles.forEach((t, i) => metricTiles[i].update(t));
  metricTiles = tiles.map((t, i) => MetricTiles.tile({ ...t, delay: i * 90 }));
  $('tiles').replaceChildren(...metricTiles.map((t) => el('div', { class: 'kpi-cell' }, t.el)));
}

const runTip = (r, line) => [el('strong', { text: `${r.task} · run ${r.runId.slice(0, 8)}` }), el('br'), line, el('br'), r.merged ? 'Merged' : r.phase === 'running' || r.phase === 'waiting' ? 'In progress' : 'Not merged'];
function runBands(host, id, rows, { value, show, axis, tip, integer, title }) {
  const vals = rows.map(value);
  const peak = vals.indexOf(Math.max(...vals));
  const r = rows[peak];
  bandChart(host, {
    id,
    label: `${title}: ${rows.map((x, i) => `${x.task} ${show(vals[i])}`).join(', ')}`,
    axis,
    integer,
    focus: peak,
    median: median(vals),
    height: 320,
    cols: rows.map((x, i) => ({ label: `${x.task} · ${x.runId.slice(0, 4)}`, value: vals[i], display: show(vals[i]), tip: () => tip(x) })),
    pill: r ? [el('b', { text: r.task }), el('i', { text: '|' }), el('b', { text: show(vals[peak]) }), el('i', { text: '|' }), `${duration(r.agentMs)} agent time`] : null,
  });
}
/* Returns by stage: a return's cause in a few words, so the same kind of failure counts together across runs. (T0-155) */
function causeOf(st) {
  const reason = String(st.reason ?? '');
  if (!reason) return { key: `${st.stage}|sent back`, text: st.stage === 'review' ? 'reviewer' : st.stage === 'audit-tests' ? 'test audit' : 'no reason' };
  if (/^founder_\w+:/.test(reason)) return { key: `${st.stage}|founder`, text: 'your changes' };
  if (/^gates failed/.test(reason)) return { key: `${st.stage}|gates`, text: 'gates failed' };
  if (/^checks not green/.test(reason)) return { key: `${st.stage}|checks`, text: 'PR checks failed' };
  if (/^the plan does not pass/.test(reason)) return { key: `${st.stage}|plan`, text: 'plan check failed' };
  if (/^the push was refused/.test(reason)) return { key: `${st.stage}|push`, text: 'push refused' };
  if (/made no new commit/.test(reason)) return { key: `${st.stage}|nocommit`, text: 'no new commit' };
  if (/^codex exited/.test(reason)) return { key: `${st.stage}|codex`, text: 'reviewer crashed' };
  const head = reason.split(/:\s|\.\s/)[0].replace(/\b[0-9a-f]{7,40}\b/g, '').trim().slice(0, 40);
  return { key: `${st.stage}|${head}`, text: head };
}
/* A block bar, after a text loader's glyph row: BLOCK_CELLS cells, the value's fill in four parts, 40% full block (█), (T0-155)
   30% dark shade (▓), 20% medium shade (▒) and 10% light shade (░), shading from our blue to lighter blues, and the rest
   of the row the light shade in grey. Each part is a box of one height whose shade pattern style.css paints, not a
   glyph: a font draws the four glyphs at different heights, snapped to pixels differently at each zoom level. */
const BLOCK_CELLS = 22;
const BLOCK_CELL_PX = 11;
const BLOCK_PARTS = [0.4, 0.3, 0.2, 0.1];
function blockBar(share) {
  const fill = Math.max(0, Math.min(1, share)) * BLOCK_CELLS;
  const part = (cells, cls) => {
    const span = el('span', { class: `blocks__part ${cls}` });
    span.style.width = `${(cells * BLOCK_CELL_PX).toFixed(2)}px`;
    return span;
  };
  return el('span', { class: 'blocks', 'aria-hidden': 'true' },
    ...BLOCK_PARTS.map((k, i) => part(fill * k, `blocks__part--${i}`)),
    part(BLOCK_CELLS - fill, 'blocks__part--track'));
}
function barRow({ label, count, sub, share, price }) {
  return el('li', { class: 'bars__row' },
    el('div', { class: 'bars__text' },
      el('span', { class: 'bars__label' }, label, el('span', { class: 'bars__count', text: ` ×${count}` })),
      sub ? el('span', { class: 'bars__sub', text: sub }) : null),
    blockBar(share),
    el('span', { class: 'bars__price', text: price }),
  );
}
/** The stages of the blueprint in order, for lists that group by stage. (T0-155) */
const stageOrder = (name) => {
  const k = (state.flow ?? []).findIndex((s) => s.name === name);
  return k < 0 ? 99 : k;
};
/* One row per stage, so the list stays as long as the blueprint however many tasks run: how many times work was (T0-155)
   sent back from that stage, what those launches cost, and its commonest causes. */
function drawWhyBack(runs) {
  const stages = new Map();
  let total = 0;
  let spent = 0;
  for (const r of runs) {
    for (const st of r.steps) {
      if (st.step === 'final' || (st.outcome !== 'revise' && st.outcome !== 'fail')) continue;
      const c = causeOf(st);
      const g = stages.get(st.stage) ?? { stage: st.stage, n: 0, usd: 0, causes: new Map(), runs: new Set() };
      g.n += 1;
      g.usd += st.costUsd ?? 0;
      g.runs.add(r.runId);
      g.causes.set(c.text, (g.causes.get(c.text) ?? 0) + 1);
      stages.set(st.stage, g);
      total += 1;
      spent += st.costUsd ?? 0;
    }
  }
  const rows = [...stages.values()].sort((a, b) => b.n - a.n || stageOrder(a.stage) - stageOrder(b.stage));
  const top = rows[0]?.n ?? 0;
  $('why-sub').textContent = total ? `${plural(total, 'return')} in ${plural(runs.length, 'run')}; the launches sent back cost ${usd(spent)}` : 'No return in this period';
  const counted = (map, n) => [...map].sort((a, b) => b[1] - a[1]).slice(0, n).map(([name, k]) => (k > 1 ? `${name} ×${k}` : name));
  $('why').replaceChildren(
    // the stage, how many times it sent work back, its commonest cause, and what the launches it sent back cost (T0-155)
    ...rows.map((g) => barRow({
      label: g.stage,
      count: g.n,
      sub: counted(g.causes, 1)[0].replace(/ ×\d+$/, ''),
      share: top ? g.n / top : 0,
      price: usd(g.usd),
    })),
  );
}

/* Over time: the runs summed by day, week or month, so a chart keeps the same number of columns however many runs (T0-155)
   there are. The grain follows the span: days up to two weeks, weeks up to six months, then months. Empty days, weeks
   or months between the first and the last are kept as zero, and only the newest PER_RUN_MAX are drawn. */
const DAY = 86400000;
function bucketsOf(runs) {
  if (!runs.length) return { grain: 'day', buckets: [] };
  const times = runs.map(lastAt);
  const span = (Math.max(...times) - Math.min(...times)) / DAY;
  const grain = span <= 14 ? 'day' : span <= 182 ? 'week' : 'month';
  const startOf = (ms) => {
    const d = new Date(ms);
    d.setHours(0, 0, 0, 0);
    if (grain === 'week') d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // weeks start on Monday (T0-155)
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
    buckets.push({ from, runs: runs.filter((r) => lastAt(r) >= from && lastAt(r) < to) });
  }
  const fmt = grain === 'month' ? { month: 'short', year: 'numeric' } : { month: 'short', day: 'numeric' };
  for (const b of buckets) b.label = `${grain === 'week' ? 'Week of ' : ''}${new Date(b.from).toLocaleDateString(undefined, fmt)}`;
  return { grain, buckets };
}
function timeBands(host, id, runs, { title, value, show, axis, integer, unit }) {
  const { grain, buckets } = bucketsOf(runs);
  const { shown, hidden } = newest(buckets, PER_RUN_MAX);
  const vals = shown.map((b) => b.runs.reduce((a, r) => a + value(r), 0));
  const peak = vals.indexOf(Math.max(...vals));
  // the tooltip names the period, its total and the runs in it, as runTip does for one run (T0-155)
  const tipOf = (b, v) => () => [el('strong', { text: b.label }), el('br'), `${show(v)} ${unit} · ${plural(b.runs.length, 'run')}`, ...b.runs.slice(0, 6).flatMap((r) => [el('br'), `${r.task}: ${show(value(r))}`]), ...(b.runs.length > 6 ? [el('br'), `and ${b.runs.length - 6} more`] : [])];
  bandChart(host, {
    id,
    label: `${title} by ${grain}: ${shown.map((b, i) => `${b.label} ${show(vals[i])}`).join(', ')}`,
    axis,
    integer,
    focus: peak,
    median: median(vals),
    height: 320,
    cols: shown.map((b, i) => ({ label: b.label, value: vals[i], display: show(vals[i]), tip: tipOf(b, vals[i]) })),
    pill: shown[peak] ? [el('b', { text: shown[peak].label }), el('i', { text: '|' }), el('b', { text: show(vals[peak]) }), el('i', { text: '|' }), plural(shown[peak].runs.length, 'run')] : null,
  });
  return { grain, shown: shown.length, hidden };
}
// each chart shows the newest runs one by one, or every run in the period summed over time; kept in this browser (T0-155)
const chartView = { cost: stored('watch.view.cost', 'runs'), returns: stored('watch.view.returns', 'runs') };
function viewSwitch(host, key) {
  host.replaceChildren(...[['runs', 'Recent runs'], ['time', 'Over time']].map(([id, name]) => el('button', {
    type: 'button', class: 'period__opt', role: 'radio', 'aria-checked': String(chartView[key] === id),
    onclick: () => {
      chartView[key] = id;
      store(`watch.view.${key}`, id);
      drawMetricCharts();
    },
  }, name)));
}
function drawMetricCharts() {
  drawWhyBack(shownRuns());
  const runs = shownRuns();
  const { shown: rows, hidden } = newest(runs, PER_RUN_MAX);
  const note = hidden ? `; the newest ${rows.length} runs, ${earlier(hidden)}` : '';
  const overTime = (o) => `summed by ${o.grain}${o.hidden ? `; the newest ${o.shown} ${o.grain}s, ${o.hidden} earlier not shown` : ''}`;
  viewSwitch($('m-cost-view'), 'cost');
  viewSwitch($('m-returns-view'), 'returns');
  const costAxis = (v, exact) => (exact ? usd(v) : `$${Math.round(v)}`);
  const countAxis = (v) => String(Math.round(v * 10) / 10);
  if (chartView.cost === 'time') {
    $('m-cost-title').textContent = 'Cost over time';
    const o = timeBands($('chart-cost-m'), 'mc', runs, { title: 'Cost over time', value: (r) => r.costUsd ?? 0, show: usd, axis: costAxis, unit: 'spent' });
    $('m-cost-sub').textContent = `US dollars ${overTime(o)}; the dashed line is the median`;
  } else {
    $('m-cost-title').textContent = 'Cost per run';
    $('m-cost-sub').textContent = `US dollars, oldest first; the dashed line is the median${note}`;
    runBands($('chart-cost-m'), 'mc', rows, { title: 'Cost per run', value: (r) => r.costUsd ?? 0, show: usd, axis: costAxis, tip: (r) => runTip(r, `${usd(r.costUsd)} · ${duration(r.agentMs)} agent time`) });
  }
  if (chartView.returns === 'time') {
    $('m-returns-title').textContent = 'Returns over time';
    const o = timeBands($('chart-returns'), 'mr', runs, { title: 'Returns over time', value: (r) => r.returns ?? 0, show: String, integer: true, axis: countAxis, unit: 'returns' });
    $('m-returns-sub').textContent = `Returns ${overTime(o)}; the dashed line is the median`;
  } else {
    $('m-returns-title').textContent = 'Returns per run';
    $('m-returns-sub').textContent = `Launches and checks sent back; the dashed line is the median${note}`;
    runBands($('chart-returns'), 'mr', rows, { title: 'Returns per run', value: (r) => r.returns ?? 0, show: String, integer: true, axis: countAxis, tip: (r) => runTip(r, plural(r.returns ?? 0, 'return')) });
  }
}

// The Runs view's run switcher in the flow card's head: one chip per open run, shown when there is more than one.
function drawRunSwitch(runs) {
  const host = $('ra-runs');
  if (!host) return;
  // a past run opened from History shows as one more chip, with its run id (T0-155)
  const past = runOf(selected)?.archived ? runOf(selected) : null;
  host.hidden = runs.length + (past ? 1 : 0) < 2;
  host.replaceChildren(
    ...runs.map((r) => el('button', { type: 'button', class: 'chip', role: 'tab', 'aria-selected': String(r.task === selected), onclick: () => select(r.task) }, r.task)),
    ...(past ? [el('button', { type: 'button', class: 'chip', role: 'tab', 'aria-selected': 'true' }, `${past.task} · ${past.runId.slice(0, 8)}`)] : []),
  );
}

// The factory graph on the Runs view (flow.js): the selected run as one node in the middle, and a ring of one node per
// stage from factory/factory.yaml around it, in order, clockwise from the top. Forward steps are solid, returns are
// dashed, coloured by the run: the edges it took are ink (returns orange, with how often), the edge into a running
// stage marches in blue, and stages it has not reached are dashed and dimmed. The run node joins the stage it is at.
// Nodes can be dragged; where each one was left is kept in this browser.
const STAGE_FLAG = { passed: ['strong', 'Passed'], active: ['run', 'Running'], waiting: ['brand', 'Waiting for you'], stopped: ['sale', 'Stopped'], todo: ['', 'Not reached'] };
const FLOW_KEY = 'factory-watch:flow-ring';
const CARD = { width: 240, height: 172 };
const HUB = { width: 320, height: 212 };
let flowCanvas = null;
let flowKey = '';
const savedSpots = () => {
  try {
    return JSON.parse(localStorage.getItem(FLOW_KEY) ?? '{}') ?? {};
  } catch {
    return {};
  }
};
function saveSpot(id, at) {
  try {
    localStorage.setItem(FLOW_KEY, JSON.stringify({ ...savedSpots(), [id]: at }));
  } catch {
    // the layout is a convenience: without storage it starts from the default each time
  }
}
// where stage i of n sits on the ring, its top-left corner, with the run node centred on (0, 0)
function ringSpot(i, n) {
  const angle = -Math.PI / 2 + (i * 2 * Math.PI) / n;
  return { x: Math.round(700 * Math.cos(angle) - CARD.width / 2), y: Math.round(470 * Math.sin(angle) - CARD.height / 2) };
}

function stageCard(stage, line, current) {
  const [kind, label] = STAGE_FLAG[line?.state ?? 'todo'] ?? STAGE_FLAG.todo;
  return el(
    'div',
    { class: 'fl-card' },
    el('div', { class: 'fl-card__head' }, el('span', { class: 'fl-card__worker', text: stage.worker || 'stage' }), flag(kind, label)),
    el(
      'div',
      { class: 'fl-card__body' },
      el('p', { class: 'fl-card__title', text: stage.name }),
      el('p', { class: 'fl-card__desc', text: stage.description }),
      stage.gates.length || line?.returns || current
        ? el('div', { class: 'fl-card__foot' }, ...stage.gates.map((g) => el('span', { class: 'fl-chip', text: g.replace(/_/g, ' ') })), line?.returns ? el('span', { class: 'fl-chip fl-chip--back', text: `sent back ${line.returns}` }) : null, current ? el('span', { class: 'fl-chip fl-chip--now', text: 'now' }) : null)
        : null,
    ),
  );
}

function hubCard(r, total) {
  if (!r) return el('div', { class: 'fl-hub' }, el('div', { class: 'fl-hub__head' }, el('span', { class: 'fl-card__worker', text: 'factory' })), el('div', { class: 'fl-hub__body' }, el('p', { class: 'fl-hub__task', text: 'No run in progress' }), el('p', { class: 'fl-hub__title', text: `${plural(total, 'stage')} around this node, in the order a run takes them.` })));
  const stat = (label, value) => el('span', { class: 'fl-hub__stat' }, el('small', { text: label }), el('b', { text: value }));
  return el(
    'div',
    { class: 'fl-hub' },
    el('div', { class: 'fl-hub__head' }, el('span', { class: 'fl-card__worker', text: `run ${r.runId.slice(0, 8)}` }), phaseFlag(r)),
    el(
      'div',
      { class: 'fl-hub__body' },
      el('p', { class: 'fl-hub__task', text: r.task }),
      el('p', { class: 'fl-hub__title', text: r.title || r.branch }),
      el('div', { class: 'fl-hub__stats' }, stat('Stage', `${r.stage ?? '-'} · ${stageIndex(r)} of ${r.stages.length}`), stat('Cost', usd(r.costUsd)), stat('Agent time', duration(r.agentMs)), stat('Returns', String(r.returns ?? 0))),
    ),
  );
}

function flowExtras(canvas) {
  const runs = el('div', { class: 'flow__panel flow__runs', id: 'ra-runs', role: 'tablist', 'aria-label': 'Open runs', hidden: '' });
  const key = el(
    'ul',
    { class: 'flow__panel flow__key', 'aria-label': 'Key' },
    el('li', {}, el('span', { class: 'flow__key-line flow__key-line--taken' }), 'taken'),
    el('li', {}, el('span', { class: 'flow__key-line flow__key-line--now' }), 'now'),
    el('li', {}, el('span', { class: 'flow__key-line flow__key-line--back' }), 'sent back'),
  );
  canvas.overlay.append(runs, key);
}

function drawFlow(r) {
  const graph = state.flow ?? [];
  if (!graph.length) return;
  if (!flowCanvas) {
    flowCanvas = Flow.mount($('flow'), { label: 'Factory stages around the selected run', fitViewPadding: 40, onNodeDragEnd: saveSpot });
    flowExtras(flowCanvas);
  }
  drawRunSwitch(state.current);
  const lines = new Map((r?.stages ?? []).map((s) => [s.name, s]));
  const order = graph.map((s) => s.name);
  // the edges this run took, from one step's stage to the next, and how often
  const taken = new Map();
  const steps = (r?.steps ?? []).filter((s) => s.step !== 'final' && s.stage !== 'end');
  for (let i = 1; i < steps.length; i += 1) {
    if (steps[i - 1].stage === steps[i].stage) continue;
    const k = `${steps[i - 1].stage}>${steps[i].stage}`;
    taken.set(k, (taken.get(k) ?? 0) + 1);
  }
  const last = steps.at(-1)?.stage;
  const into = r && r.phase === 'running' && last && last !== r.stage ? `${last}>${r.stage}` : '';
  const key = JSON.stringify([r?.task, r?.phase, r?.costUsd, r?.agentMs, r?.stages, [...taken], into, graph.length]);
  if (key === flowKey) return;
  flowKey = key;
  const spots = savedSpots();
  const at = (id, fallback) => (spots[id] ? { x: spots[id].x, y: spots[id].y } : fallback);
  const here = r && r.phase !== 'done' && order.includes(r.stage) ? r.stage : null;
  flowCanvas.setNodes([
    { id: '#run', position: at('#run', { x: -HUB.width / 2, y: -HUB.height / 2 }), content: hubCard(r, graph.length), contentKey: key, className: `fl-node fl-node--hub is-${r?.phase ?? 'none'}`, title: r ? `${r.task}: ${r.title || r.branch}` : 'No run in progress' },
    ...graph.map((stage, i) => {
      const line = lines.get(stage.name);
      const current = here === stage.name;
      return { id: stage.name, position: at(stage.name, ringSpot(i, graph.length)), content: stageCard(stage, line, current), contentKey: JSON.stringify([line, current]), className: `fl-node is-${line?.state ?? 'todo'}`, off: !line || line.state === 'todo', selected: current, title: stage.description };
    }),
  ]);
  const edges = [];
  const seen = new Set();
  if (here) {
    const s = lines.get(here)?.state;
    edges.push({ from: '#run', to: here, variant: 'bezier', arrow: true, animated: s === 'active', color: s === 'active' ? 'info' : s === 'waiting' ? 'warning' : s === 'stopped' ? 'danger' : 'primary', width: 2, title: `${r.task} is at ${here}` });
  }
  for (const stage of graph) {
    for (const t of stage.to) {
      if (t.stage === 'end' || t.stage === stage.name || !order.includes(t.stage)) continue;
      const k = `${stage.name}>${t.stage}`;
      if (seen.has(k)) continue;
      seen.add(k);
      const back = order.indexOf(t.stage) < order.indexOf(stage.name);
      const times = taken.get(k) ?? 0;
      const title = stage.to.filter((x) => x.stage === t.stage).map((x) => `${stage.name} → ${t.stage}${x.outcome ? ` (${x.outcome})` : ''}: ${x.when}`).join('\n');
      if (back) edges.push({ from: stage.name, to: t.stage, variant: 'bezier', dashed: true, arrow: true, color: times ? 'warning' : undefined, label: times ? `↺ ${times}` : undefined, width: times ? 2 : 1.25, title });
      else edges.push({ from: stage.name, to: t.stage, variant: 'bezier', arrow: true, color: k === into ? 'info' : times ? 'primary' : undefined, animated: k === into, width: times || k === into ? 2 : 1.5, title });
    }
  }
  flowCanvas.setEdges(edges);
}

// A stage track: one node per stage joined by a line; passed nodes are filled, the current one is ringed and
// pulses, the rest are hollow. Compact tracks name only the current stage.
function track(r, { compact } = {}) {
  return el(
    'ol',
    { class: `track${compact ? ' track--compact' : ''}`, 'aria-label': `Stages, ${r.stage ?? 'none'} is current` },
    ...r.stages.map((s) => {
      const current = s.state === 'active' || s.state === 'waiting' || s.state === 'stopped';
      return el(
        'li',
        { class: `track__node is-${s.state}`, 'aria-current': current ? 'step' : null, title: `${s.name}: ${s.state === 'todo' ? 'not reached' : s.state}${s.returns ? `, sent back ${s.returns}` : ''}` },
        el('span', { class: 'track__dot', 'aria-hidden': 'true' }),
        compact && !current ? null : el('span', { class: 'track__name', text: s.returns ? `${s.name} ↺${s.returns}` : s.name }),
      );
    }),
  );
}

// The Overview's Live activity: the run's entries as ToolGroups (tool-group.js). Each agent message opens a group and
// the tool calls after it nest under it, so a group reads as "what the agent said it would do, then what it did". The
// newest group of a running run is pending (it shimmers and streams), a stopped run's last group is interrupted, and
// the rest are completed, closed, with their counts and how long they took. Newest at the bottom, like a session.
const ACTIVITY_GROUPS = 12;
const CATEGORY = { Read: 'file', Write: 'file', Edit: 'file', MultiEdit: 'file', NotebookEdit: 'file', Grep: 'search', Glob: 'search', WebSearch: 'search', WebFetch: 'search', ToolSearch: 'search', Bash: 'command', PowerShell: 'command' };
const CHANGES = new Set(['Write', 'Edit', 'MultiEdit', 'NotebookEdit']);
// One Live activity panel: its feed host, the aside that counts its tool calls, and the groups it shows.
function activityPanel(feedId, asideId) {
  return { feedId, asideId, task: null, groups: new Map() };
}
const overviewActivity = activityPanel('activity', 'activity-aside');

function activityModel(entries, phase) {
  const groups = [];
  let g = null;
  for (const e of entries) {
    if (e.kind === 'message' || !g) {
      g = { key: `${e.session}|${e.at}|${groups.length}`, note: e.kind === 'message' ? e.text : '', label: e.label, start: e.at, end: e.at, tools: [], tokens: new Map() };
      groups.push(g);
    }
    // output tokens per message, counted once at the largest value any of its lines reports
    if (e.message) g.tokens.set(e.message, Math.max(g.tokens.get(e.message) ?? 0, e.tokens ?? 0));
    if (e.kind === 'message' && g.tools.length === 0 && g.note === e.text) continue;
    g.end = e.at;
    g.tools.push({ name: e.tool, category: CATEGORY[e.tool] ?? 'generic', title: e.tool, subtitle: `${e.text}${e.sidechain ? ' · subagent' : ''}` });
  }
  const shown = groups.slice(-ACTIVITY_GROUPS);
  return shown.map((g, i) => {
    const last = i === shown.length - 1;
    const busy = g.tools.some((t) => t.category === 'command' || CHANGES.has(t.name));
    const state = last && phase === 'running' ? 'pending' : last && (phase === 'stopped' || phase === 'interrupted') ? 'interrupted' : 'completed';
    const end = state === 'pending' ? Date.now() : Date.parse(g.end);
    return {
      key: g.key,
      note: g.note,
      stage: g.label,
      props: {
        state,
        description: g.tools.length || (last && phase === 'running') ? '' : g.note,
        nestedTools: g.tools.map(({ category, title, subtitle }) => ({ category, title, subtitle })),
        completeLabel: g.tools.length ? (busy ? 'Worked' : 'Explored') : 'Said',
        shimmerLabel: g.tools.length ? (busy ? 'Working' : 'Exploring') : 'Thinking',
        interruptedLabel: `Run ${phase} here${g.tools.length ? `, after ${plural(g.tools.length, 'tool call')}` : ''}`,
        elapsedTime: elapsedWithTokens(g.tools.length || state === 'pending' ? end - Date.parse(g.start) : null, [...g.tokens.values()].reduce((a, b) => a + b, 0)),
        maxVisibleTools: 5,
        defaultOpen: true,
      },
    };
  });
}

// "1m 12s · ↓ 1.2k tokens", as Claude Code shows a turn: its time, then the output tokens the model wrote.
const tokenCount = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));
function elapsedWithTokens(ms, tokens) {
  const parts = [];
  if (ms != null) parts.push(duration(Math.max(0, ms)));
  if (tokens > 0) parts.push(`↓ ${tokenCount(tokens)} tokens`);
  return parts.join(' · ') || undefined;
}

function drawActivity(panel, entries, phase) {
  const activityGroups = panel.groups;
  const host = $(panel.feedId);
  const near = host.scrollHeight - host.scrollTop - host.clientHeight < 40;
  const model = activityModel(entries, phase);
  const keep = new Set(model.map((m) => m.key));
  for (const [k, a] of activityGroups) {
    if (keep.has(k)) continue;
    a.group.destroy();
    a.node.remove();
    activityGroups.delete(k);
  }
  host.querySelector('.tg-empty')?.remove();
  let prev = null;
  for (const m of model) {
    let a = activityGroups.get(m.key);
    if (!a) {
      const node = el('div', { class: 'tg-entry' });
      const note = el('p', { class: 'tg-entry__note' });
      const slot = el('div', {});
      node.append(note, slot);
      a = { node, note, group: ToolGroup.mount(slot, m.props) };
      activityGroups.set(m.key, a);
    } else a.group.update(m.props);
    a.note.textContent = m.props.nestedTools.length || m.props.state !== 'completed' ? m.note : '';
    a.note.hidden = !a.note.textContent;
    if (prev ? prev.nextElementSibling !== a.node : host.firstElementChild !== a.node) (prev ? prev.after(a.node) : host.prepend(a.node));
    prev = a.node;
  }
  if (near) host.scrollTop = host.scrollHeight;
  const tools = model.reduce((n, m) => n + m.props.nestedTools.length, 0);
  $(panel.asideId).replaceChildren(el('span', { class: 'aside__label', text: 'tool calls' }), el('b', { class: 'aside__value', text: String(tools) }));
}

function clearActivity(panel, text) {
  for (const a of panel.groups.values()) a.group.destroy();
  panel.groups.clear();
  $(panel.feedId).replaceChildren(...(text ? [el('p', { class: 'empty tg-empty', text })] : []));
  $(panel.asideId).replaceChildren();
}

async function drawFeed() {
  if (view !== 'overview') return;
  const panel = overviewActivity;
  const task = state ? openFocus()?.task : null;
  if (!task) {
    clearActivity(panel, 'Nothing is running.');
    panel.task = null;
    return;
  }
  const res = await fetch(`/api/feed?task=${encodeURIComponent(task)}`);
  if (!res.ok || task !== openFocus()?.task) return;
  const feed = await res.json();
  if (panel.task !== task) clearActivity(panel, '');
  panel.task = task;
  if (feed.entries.length) drawActivity(panel, feed.entries, state.current.find((r) => r.task === task)?.phase);
  else clearActivity(panel, 'No session has written anything yet.');
}

/* History: every run, open and past, in one table to search, filter by outcome and sort. A row opens that run's flow (T0-155)
   on the Runs tab. The search, filter and sort are kept in this browser. */
const OUTCOMES = [['all', 'All'], ['merged', 'Merged'], ['open', 'Open'], ['waiting', 'Waiting'], ['stopped', 'Stopped']];
const OUTCOME_FLAG = { merged: ['strong', 'Merged'], open: ['run', 'Open'], waiting: ['brand', 'Waiting'], stopped: ['sale', 'Stopped'], ended: ['', 'Ended'] };
function outcomeOf(r) {
  if (r.merged) return 'merged';
  const last = r.steps.at(-1);
  if (r.needsFounder || (last?.step === 'final' && last.outcome === 'waiting')) return 'waiting';
  if (last?.step === 'final' && last.outcome === 'stopped') return 'stopped';
  return r.archived ? 'ended' : 'open';
}
const HIST_COLUMNS = [
  { key: 'task', name: 'Task', value: (r) => r.task },
  { key: 'run', name: 'Run' },
  { key: 'ended', name: 'Last activity', value: lastAt },
  { key: 'outcome', name: 'Outcome' },
  { key: 'last', name: 'Last step' },
  { key: 'returns', name: 'Returns', num: true, value: (r) => r.returns ?? 0 },
  { key: 'time', name: 'Agent time', num: true, value: (r) => r.agentMs ?? 0 },
  { key: 'cost', name: 'Cost', num: true, value: (r) => r.costUsd ?? 0 },
];
const hist = { q: '', outcome: stored('watch.hist.outcome', 'all'), sort: stored('watch.hist.sort', 'ended'), dir: Number(stored('watch.hist.dir', '-1')) || -1 };
$('hist-q').addEventListener('input', (e) => {
  hist.q = e.target.value;
  drawHistory();
});
function drawHistory() {
  if (!state) return;
  const all = [...state.current, ...state.history];
  const q = hist.q.trim().toLowerCase();
  const rows = all
    .filter((r) => hist.outcome === 'all' || outcomeOf(r) === hist.outcome)
    .filter((r) => !q || [r.task, r.title, r.runId, r.stage, ...r.steps.slice(-1).map((st) => `${st.stage} ${st.outcome} ${st.reason ?? ''}`)].join(' ').toLowerCase().includes(q));
  const col = HIST_COLUMNS.find((c) => c.key === hist.sort && c.value) ?? HIST_COLUMNS[2];
  // the poll redraws every few seconds; the table is rebuilt only when what it shows changed (T0-155)
  if (unchanged('hist', JSON.stringify([hist, rows.map((r) => [r.runId, r.updatedAt, r.costUsd, r.phase, r.returns])]))) return;
  rows.sort((a, b) => {
    const x = col.value(a);
    const y = col.value(b);
    return (typeof x === 'string' ? x.localeCompare(y) : x - y) * hist.dir || lastAt(b) - lastAt(a);
  });
  $('history-count').textContent = rows.length === all.length ? plural(all.length, 'run') : `${rows.length} of ${plural(all.length, 'run')}`;
  $('hist-outcome').replaceChildren(...OUTCOMES.map(([id, name]) => el('button', {
    type: 'button', class: 'period__opt', role: 'radio', 'aria-checked': String(id === hist.outcome),
    onclick: () => {
      hist.outcome = id;
      store('watch.hist.outcome', id);
      drawHistory();
    },
  }, name)));
  $('hist-head').replaceChildren(...HIST_COLUMNS.map((c) => {
    const on = c.value && c.key === col.key;
    const th = el('th', { scope: 'col', class: c.num ? 'num' : null, 'aria-sort': on ? (hist.dir > 0 ? 'ascending' : 'descending') : null });
    if (!c.value) {
      th.textContent = c.name;
      return th;
    }
    th.append(el('button', {
      type: 'button', class: `th-sort${on ? ' is-on' : ''}`,
      onclick: () => {
        hist.dir = hist.sort === c.key ? -hist.dir : c.num || c.key === 'ended' ? -1 : 1;
        hist.sort = c.key;
        store('watch.hist.sort', hist.sort);
        store('watch.hist.dir', String(hist.dir));
        drawHistory();
      },
    }, c.name, el('span', { class: 'th-sort__arrow', 'aria-hidden': 'true', text: on ? (hist.dir > 0 ? '↑' : '↓') : '' })));
    return th;
  }));
  $('history-rows').replaceChildren(
    ...rows.map((r) => {
      const last = r.steps.at(-1);
      const open = () => select(r.archived ? r.runId : r.task);
      const [kind, label] = OUTCOME_FLAG[outcomeOf(r)];
      return el(
        'tr',
        { class: 'row-link', tabindex: '0', 'aria-label': `Open ${r.task}, run ${r.runId.slice(0, 8)}, on the Runs tab`, onclick: open, onkeydown: (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), open()) },
        el('td', {}, el('span', { class: 'task', text: r.task }), el('span', { class: 'sub', text: r.title })),
        el('td', { text: r.runId.slice(0, 8) }),
        el('td', { text: when(r.updatedAt) }),
        el('td', {}, flag(kind, label)),
        el('td', { class: 'last', text: last ? `${last.stage} ${last.outcome}${last.reason ? `: ${last.reason}` : ''}` : 'no steps' }),
        el('td', { class: 'num', text: String(r.returns) }),
        el('td', { class: 'num', text: duration(r.agentMs) }),
        el('td', { class: 'num', text: usd(r.costUsd) }),
      );
    }),
    ...(rows.length ? [] : [el('tr', {}, el('td', { colspan: String(HIST_COLUMNS.length), class: 'empty-row', text: 'No run matches.' }))]),
  );
}


function draw() {
  if (!state) return;
  const runs = state.current;
  if (!selected || !runOf(selected)) selected = runs.find((r) => r.needsFounder || r.phase === 'running')?.task ?? runs[0]?.task ?? null;
  const asks = runs.filter((r) => r.needsFounder).length;
  drawAsks(runs);
  drawPeriod();
  drawSince();
  drawStrip(runs);
  if (view === 'overview') drawOverview(runs);
  if (view === 'runs') {
    drawFlow(runOf(selected));
  }
  drawMetrics();
  if (view === 'metrics') drawMetricCharts();
  drawHistory();
  document.title = asks ? `(${asks}) Factory watch` : 'Factory watch';
}

function select(task) {
  selected = task;
  history.replaceState(null, '', `?view=runs#${encodeURIComponent(task)}`);
  showView('runs');
}

function showView(name) {
  view = name;
  for (const s of document.querySelectorAll('.view')) s.hidden = s.dataset.view !== name;
  for (const a of document.querySelectorAll('.tab')) {
    if (a.dataset.view === name) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  $('view-title').textContent = TITLES[name];
  tooltip().hidden = true;
  if (state) {
    draw();
    drawFeed();
  }
}

async function tick() {
  try {
    const res = await fetch('/api/state');
    if (!res.ok) throw new Error(String(res.status));
    state = await res.json();
    draw();
    await drawFeed();
  } catch {
    // the next poll tries again; the page keeps what it last drew
  }
}

const go = (name) => (e) => {
  e.preventDefault();
  history.replaceState(null, '', `?view=${name}${location.hash}`);
  showView(name);
};
// the icons written in the page name their file in data-icon
for (const n of document.querySelectorAll('.icon[data-icon]')) n.style.setProperty('--icon', `url("/icons/${n.dataset.icon}.svg")`);
for (const a of document.querySelectorAll('.tab')) a.addEventListener('click', go(a.dataset.view));
for (const a of document.querySelectorAll('[data-go]')) a.addEventListener('click', go(a.dataset.go));
let resizeTimer;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(draw, 150);
});
// ?view=runs, ?view=metrics or ?view=history opens that view, so it can be bookmarked
const asked = new URLSearchParams(location.search).get('view');
showView(VIEWS.includes(asked) ? asked : 'overview');
// the first draw waits for Inter, so the cards are measured at the size they keep
document.fonts.ready.then(tick, tick);
setInterval(tick, EVERY_MS);
