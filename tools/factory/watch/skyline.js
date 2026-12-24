/* The Overview's activity skyline (T0-155): a year of the factory's agent steps as a contribution grid seen from a
   corner, one bar per day in columns of eight days, each as tall as the day's steps. The first time the graph is seen the grid
   rises out of a flat map into the skyline in a wave from the oldest column of days to the newest. Hover, tap or use the arrow keys for a slot; hover a legend swatch to pick out a level; drag to turn it
   and double-click to set it straight. Written for this page in its Inter and blues; styled by the .sky rules.

   Skyline.mount(host) -> { setData(times, now), destroy() }
     times: every step's time (ISO strings or Dates); now: the end of the window (defaults to now). */
window.Skyline = (() => {
  const LEVELS = ['#e9edf5']; // a slot with no steps; a busy slot is painted with FACE and BLOOM below (T0-155)
  /* The Cost by stage wheel's own gradient (wheel.js, its wedge fill), stop for stop: near-black navy at the floor, (T0-155)
     navy, then the light blue at the height of the busiest slot. A bar shows the gradient up to its own height, so a
     busier slot ends lighter; the top faces carry the wheel's thin white-cyan rim. */
  // the Cost by stage wheel's lit wedge (wheel.js) in its shape, up each bar from its floor to its own top, but with our (T0-155)
  // blue as the darkest colour: the base gradient lightens from it, and the bloom the wheel centres at 94% of the wedge
  // with a radius of 85% of it, here taken along the bar's height, lightens the top half further
  const FACE = [[0, '#2f6bff'], [0.38, '#3a73ff'], [0.68, '#4a80ff'], [0.88, '#5d8eff'], [1, '#6e9aff']];
  const BLOOM = [[0.09, '#2f6bff', 0], [0.345, '#467dff', 0.18], [0.634, '#7ea6ff', 0.42], [0.94, '#c2ffff', 0.34], [1, '#c2ffff', 0.34]];
  const TOP = '#8fb2ff'; // the tip: #6e9aff under the bloom's #c2ffff at 34% (T0-155)
  /** A CSS gradient up a swatch from [at, colour] stops. (T0-155) */
  const linear = (list) => `linear-gradient(to top, ${list.map(([at, color]) => `${color} ${(at * 100).toFixed(1)}%`).join(', ')})`;
  const RIM = '194,255,255'; // #c2ffff (T0-155)
  const TOP_Z = 7.35; // heightOf's tallest bar
  const BLUE = [47, 107, 255]; // #2f6bff, the darkest a bar gets
  const INK = [10, 10, 10];
  const YAW = Math.PI / 4; // the skyline's corner view
  const ELEV = (36 * Math.PI) / 180;
  const YAW_LIMIT = [(8 * Math.PI) / 180, (82 * Math.PI) / 180]; // the turn stays within one quadrant, so the
  const ELEV_LIMIT = [(18 * Math.PI) / 180, (62 * Math.PI) / 180]; // same two sides always face the viewer
  const MORPH_MS = 1300;
  const LIFT = 0.7;
  const HOUR = 3600000;
  const DAY = 24 * HOUR;

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const mix = (a, b, k) => a + (b - a) * k;
  const inOut = (x) => {
    const t = clamp(x, 0, 1);
    return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
  };
  const out = (x) => 1 - (1 - clamp(x, 0, 1)) ** 3;
  const fade = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const css = ([r, g, b]) => `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const noun = (n) => `${n.toLocaleString('en-US')} ${n === 1 ? 'step' : 'steps'}`;
  const dayOf = (ms) => {
    const d = new Date(ms);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  };
  const plusDays = (ms, k) => {
    const d = new Date(ms);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + k).getTime();
  };
  const fmt = (ms, o) => new Date(ms).toLocaleString('en-US', o);

  /* The year: the last 365 days in columns of ROWS days each, oldest first, so the grid is ROWS slots across. Every (T0-155)
     slot is a local day [start, end); `col` and `row` place it, `when` names it. */
  const ROWS = 8;
  const PERIODS = {
    Yearly: {
      grid(now) {
        const last = dayOf(now);
        const first = plusDays(last, -364);
        const slots = [];
        for (let d = first, i = 0; d <= last; d = plusDays(d, 1), i++) slots.push({ col: Math.floor(i / ROWS), row: i % ROWS, start: d, end: plusDays(d, 1) });
        const cols = Math.ceil(slots.length / ROWS);
        const colLabels = [];
        for (let col = 0, prev = -1; col < cols; col++) {
          const m = new Date(slots[col * ROWS].start).getMonth();
          if (m !== prev && col > 0) colLabels.push({ col, text: fmt(slots[col * ROWS].start, { month: 'short' }) });
          prev = m;
        }
        return { cols, rows: ROWS, slots, colLabels };
      },
      when: (s) => fmt(s.start, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }),
    },
  };
  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  /* The grid for a period: each slot with its step count and level, and the figures the graph shows. */
  function layout(times, period, now) {
    const p = PERIODS[period];
    const grid = p.grid(now);
    const at = times.map((x) => +new Date(x)).filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
    let k = 0;
    const order = [...grid.slots].sort((a, b) => a.start - b.start);
    for (const slot of order) {
      while (k < at.length && at[k] < slot.start) k++;
      let c = 0;
      while (k < at.length && at[k] < slot.end) {
        c++;
        k++;
      }
      slot.count = c;
    }
    grid.slots.forEach((slot, i) => {
      slot.order = order.indexOf(slot) / Math.max(1, order.length - 1); // 0 oldest to 1 newest, for the rising wave
      slot.index = i;
    });
    const busy = grid.slots.map((x) => x.count).filter((x) => x > 0).sort((a, b) => a - b);
    // levels by quarters of a busy slot, the 95th percentile, so one huge slot leaves the rest readable
    const p95 = busy[Math.floor(0.95 * (busy.length - 1))] ?? 0;
    for (const x of grid.slots) x.level = x.count === 0 ? 0 : p95 === 0 ? 4 : 1 + Math.min(3, Math.floor((x.count / p95) * 4));
    // days with steps, oldest first, for the streaks
    const days = [];
    for (let d = dayOf(order[0]?.start ?? now); d <= dayOf(now); d = plusDays(d, 1)) days.push({ day: d, count: 0 });
    for (const x of grid.slots) {
      const day = days.find((d) => d.day === dayOf(x.start));
      if (day) day.count += x.count;
    }
    let run = 0;
    let from = null;
    let longest = { days: 0, from: null, to: null };
    for (const d of days) {
      if (d.count > 0) {
        if (!run) from = d.day;
        run++;
        if (run > longest.days) longest = { days: run, from, to: d.day };
      } else run = 0;
    }
    // the run that reaches today, or yesterday while today is still young
    let j = days.length - 1;
    if (j >= 0 && days[j].count === 0) j--;
    const upTo = j;
    while (j >= 0 && days[j].count > 0) j--;
    const current = upTo - j > 0 ? { days: upTo - j, from: days[j + 1].day, to: days[upTo].day } : { days: 0, from: null, to: null };
    const top = grid.slots.reduce((a, x) => (x.count > (a?.count ?? 0) ? x : a), null);
    return {
      ...grid,
      period,
      cells: grid.slots,
      max: busy.at(-1) ?? 0,
      total: busy.reduce((a, b) => a + b, 0),
      top,
      longest,
      current,
      first: order[0]?.start ?? now,
      last: now,
    };
  }

  /** A bar's height in cells: a slab for a slot with no steps, up to about seven for the busiest. */
  const heightOf = (count, max) => (count > 0 && max > 0 ? 0.35 + (count / max) ** 0.8 * 7 : 0.2);
  /** How far up a bar is, 0 to 1, at morph time t; `order` runs 0 (oldest slot) to 1 (newest), so the wave follows time. */
  const riseOf = (t, order) => out((t - order * 0.42) / 0.58);
  /** The camera at morph e (0 straight down, 1 the corner) with the reader's turn added in proportion to e. */
  function cameraAt(e, dYaw, dElev, base = YAW) {
    const yaw = clamp(mix(0, base + dYaw, e), 0, YAW_LIMIT[1]);
    const elev = mix(Math.PI / 2, clamp(ELEV + dElev, ELEV_LIMIT[0], ELEV_LIMIT[1]), e);
    return { c: Math.cos(yaw), s: Math.sin(yaw), se: Math.sin(elev), ce: Math.cos(elev) };
  }

  function mount(host) {
    const root = el('div', 'sky');
    const head = el('header', 'card__head sky-head');
    const title = el('div');
    const h = el('h2', 'card__title', 'Contributions');
    h.id = 'sky-title';
    title.append(h);
    head.append(title);

    const stage = el('div', 'sky-stage');
    const canvas = el('canvas', 'sky-canvas');
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'img');
    const tip = el('div', 'sky-tip');
    tip.setAttribute('role', 'tooltip');
    const cornersTop = el('div', 'sky-corner sky-corner--top');
    const cornersFoot = el('div', 'sky-corner sky-corner--foot');
    stage.append(canvas, cornersTop, cornersFoot, tip);
    const row = el('div', 'sky-row');
    const foot = el('div', 'sky-foot');
    const hint = el('span', 'sky-hint', 'Drag to turn · double-click to set it straight');
    const legend = el('div', 'sky-legend');
    legend.append(el('span', '', 'Less'));
    const names = ['No steps', 'Light', 'Moderate', 'Busy', 'Busiest'];
    const swatches = names.map((_, i) => {
      const b = el('button', 'sky-swatch');
      b.type = 'button';
      // a busy level's swatch is a short bar in the wheel's colours, taller for the busier levels (T0-155)
      b.style.background = i ? `${linear(BLOOM.map(([at, hex, a]) => [at, `rgba(${rgbOf(hex).join(',')},${a})`]))}, ${linear(FACE)}` : LEVELS[0];
      if (i) b.style.height = `${5 + 2 * i}px`;
      b.title = names[i];
      b.setAttribute('aria-label', `Pick out the slots marked ${names[i].toLowerCase()}`);
      return b;
    });
    legend.append(...swatches, el('span', '', 'More'));
    foot.append(hint, legend);
    const say = el('p', 'sr-only');
    say.setAttribute('aria-live', 'polite');
    root.append(head, stage, row, foot, say);
    host.replaceChildren(root);

    const period = 'Yearly';
    let times = [];
    let nowAt = Date.now();
    let data = layout([], period, nowAt);
    let n = 0;
    let heights = new Float32Array(0);
    let zs = new Float32Array(0);
    let lift = new Float32Array(0);
    let dim = new Float32Array(0);
    let quads = [];
    let order = [];
    let t = 0; // morph time, 0 flat to 1 skyline
    let entered = false;
    let yaw = 0;
    let elev = 0;
    let yawGoal = 0;
    let elevGoal = 0;
    let W = 0;
    let H2 = 0;
    let H3 = 0;
    let Hmax = 0;
    let baseYaw = YAW;
    let dpr = 1;
    let hovered = -1;
    let pinned = -1;
    let active = -1;
    let level = -1; // the legend level picked out
    let raf = 0;
    let last = 0;

    function load() {
      n = data.cells.length;
      heights = Float32Array.from(data.cells, (c) => heightOf(c.count, data.max));
      zs = new Float32Array(n);
      lift = new Float32Array(n);
      dim = new Float32Array(n);
      order = Array.from({ length: n }, (_, i) => i);
      hovered = pinned = active = -1;
      tip.classList.remove('is-shown');
    }

    /** The scene's screen extent for camera cam at morph e, bars at full height or as they stand. */
    function extent(cam, e, full) {
      const w = mix(0.8, 0.95, e);
      const off = (1 - w) / 2;
      let x0 = Infinity;
      let x1 = -Infinity;
      let y0 = Infinity;
      let y1 = -Infinity;
      const add = (x, y, z) => {
        const X = x * cam.c - y * cam.s;
        const Y = (x * cam.s + y * cam.c) * cam.se - z * cam.ce;
        x0 = Math.min(x0, X);
        x1 = Math.max(x1, X);
        y0 = Math.min(y0, Y);
        y1 = Math.max(y1, Y);
      };
      for (let i = 0; i < n; i++) {
        const c = data.cells[i];
        const z = full ? heights[i] * e : zs[i];
        for (const [dx, dy] of [[0, 0], [w, 0], [0, w], [w, w]]) {
          add(c.col + off + dx, c.row + off + dy, z);
          add(c.col + off + dx, c.row + off + dy, 0);
        }
      }
      // room for the slot names along the front edge in the skyline
      add(0, data.rows + 1.5 * e, 0);
      add(data.cols, data.rows + 1.5 * e, 0);
      return { x0, x1, y0, y1 };
    }

    function relayout() {
      W = Math.round(stage.clientWidth);
      if (!W || !n) return;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      const f = extent(cameraAt(0, 0, 0), 0, true);
      H2 = 24 + ((f.y1 - f.y0) / (f.x1 - f.x0)) * (W - 34);
      const r = extent(cameraAt(1, 0, 0), 1, true);
      const natural = ((r.y1 - r.y0) / (r.x1 - r.x0)) * (W - 40) + 40;
      H3 = Math.max(Math.min(natural, W * 0.6, 520), Math.min(natural, 240));
      Hmax = Math.ceil(Math.max(H2, H3, stage.clientHeight));
      // a tall, narrow stage turns the corner view further, so the year runs down the diagonal from corner to corner
      const slope = (Hmax - 60) / Math.max(1, W - 40);
      baseYaw = clamp(Math.atan(slope / Math.sin(ELEV)), YAW, (68 * Math.PI) / 180);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(Hmax * dpr);
      canvas.style.width = `${W}px`;
      canvas.style.height = `${Hmax}px`;
      root.classList.toggle('is-wide', W >= 340);
      draw();
    }

    function quadPath(ctx, q, r) {
      if (r < 0.3) {
        ctx.moveTo(q[0][0], q[0][1]);
        for (let j = 1; j < 4; j++) ctx.lineTo(q[j][0], q[j][1]);
        ctx.closePath();
        return;
      }
      // soft corners: start mid-edge and round each corner toward the next
      ctx.moveTo((q[3][0] + q[0][0]) / 2, (q[3][1] + q[0][1]) / 2);
      for (let j = 0; j < 4; j++) ctx.arcTo(q[j][0], q[j][1], q[(j + 1) % 4][0], q[(j + 1) % 4][1], r);
      ctx.closePath();
    }

    function draw() {
      if (!W || !n) return;
      const ctx = canvas.getContext('2d');
      const e = inOut(t);
      const cam = cameraAt(e, yaw, elev, baseYaw);
      // the graph asks for its own height as a minimum; when the row is taller the stage grows and the graph fills it
      stage.style.minHeight = `${mix(H2, H3, e).toFixed(1)}px`;
      const Hc = Math.min(Hmax, Math.max(mix(H2, H3, e), stage.clientHeight));
      root.classList.toggle('is-3d', e > 0.5);
      for (let i = 0; i < n; i++) zs[i] = riseOf(t, data.cells[i].order) * heights[i];
      const b = extent(cam, e, false);
      const pad = mix(2, 6, e);
      const left = pad + 30 * (1 - e);
      const top = pad + 20 * (1 - e);
      const aw = W - left - pad;
      const ah = Hc - top - pad;
      const k = Math.min(aw / Math.max(1e-6, b.x1 - b.x0), ah / Math.max(1e-6, b.y1 - b.y0));
      const ox = left + (aw - (b.x1 - b.x0) * k) / 2 - b.x0 * k;
      const oy = top + (ah - (b.y1 - b.y0) * k) / 2 - b.y0 * k;
      const P = (x, y, z) => [ox + (x * cam.c - y * cam.s) * k, oy + ((x * cam.s + y * cam.c) * cam.se - z * cam.ce) * k];

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, Hmax);
      // far bars first, so nearer ones cover them
      const depth = (i) => (data.cells[i].col + 0.5) * cam.s + (data.cells[i].row + 0.5) * cam.c;
      order.sort((a, c) => depth(a) - depth(c));
      const w = mix(0.8, 0.95, e);
      const off = (1 - w) / 2;
      const round = mix(0.16, 0.04, e) * k;
      const edge = (1 - e) * 0.06;
      quads = new Array(n);
      for (const i of order) {
        const c = data.cells[i];
        const x0 = c.col + off;
        const y0 = c.row + off;
        const x1 = x0 + w;
        const y1 = y0 + w;
        const z = zs[i] + lift[i] * LIFT * e;
        const topQ = [P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z)];
        const tall = z * cam.ce * k;
        const front = tall > 0.35 && w * cam.c * k > 0.35 ? [P(x0, y1, 0), P(x1, y1, 0), topQ[2], topQ[3]] : null;
        const side = tall > 0.35 && w * cam.s * k > 0.35 ? [P(x1, y0, 0), P(x1, y1, 0), topQ[2], topQ[1]] : null;
        quads[i] = { top: topQ, front, side };
        // the colour: its level, faded toward empty when another level is picked out, inked a little when active (T0-155)
        // a slot faded back while another level is picked out
        ctx.globalAlpha = 1 - 0.72 * dim[i];
        const busy = c.level > 0;
        // the gradient runs up the bar's own corner, from its floor to its own top; the side face is pulled toward (T0-155)
        // our blue, never past it, so the bar keeps its depth
        const along = (x, y, list) => {
          const [ax, ay] = P(x, y, 0);
          const [bx, by] = P(x, y, Math.max(z, 0.01));
          const g = ctx.createLinearGradient(ax, ay, bx, by);
          for (const [at, color] of list) g.addColorStop(at, color);
          return g;
        };
        const face = (quad, x, y, shade) => {
          ctx.beginPath();
          quadPath(ctx, quad, 0);
          ctx.fillStyle = along(x, y, FACE.map(([at, hex]) => [at, css(rgbOf(hex).map((v, j) => mix(v, BLUE[j], shade)))]));
          ctx.fill();
          ctx.fillStyle = along(x, y, BLOOM.map(([at, hex, a]) => [at, `rgba(${rgbOf(hex).join(',')},${(a * (1 - shade)).toFixed(3)})`]));
          ctx.fill();
        };
        if (front) face(front, x0, y1, 0);
        if (side) face(side, x1, y1, 0.3);
        let col = rgbOf(busy ? TOP : LEVELS[0]);
        if (lift[i] > 0.002) col = col.map((v, j) => mix(v, busy ? 255 : INK[j], 0.16 * lift[i]));
        ctx.beginPath();
        quadPath(ctx, topQ, round);
        ctx.fillStyle = css(col);
        ctx.fill();
        if (busy && z > 0.3) {
          // the wheel's crisp rim: a little white on the lit top, stronger on the taller bars (T0-155)
          ctx.strokeStyle = `rgba(${RIM},${(0.25 + 0.5 * (z / TOP_Z)).toFixed(3)})`;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        if (edge > 0.004) {
          ctx.strokeStyle = `rgba(10,10,10,${edge.toFixed(3)})`;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        if (lift[i] > 0.02) {
          ctx.strokeStyle = `rgba(10,10,10,${(0.85 * lift[i]).toFixed(3)})`;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }

      // the slot names along the front edge of the skyline, fading in as it rises
      ctx.font = '400 11px Inter, sans-serif';
      const skyA = fade(0.62, 1, e);
      if (skyA > 0.004) {
        ctx.fillStyle = `rgba(110,110,110,${skyA.toFixed(3)})`;
        // each name ends just short of the front edge, beside its week, so it never touches the grid
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        let room = -Infinity;
        for (const { col, text } of data.colLabels) {
          const [x, y] = P(col + 0.5, data.rows + 0.4, 0);
          const tw = ctx.measureText(text).width;
          if (y < room || x - 8 - tw < 0) continue;
          ctx.fillText(text, x - 8, y);
          room = y + 13;
        }
      }

      // the tooltip rides the active bar through the morph and the turn
      if (active >= 0 && quads[active]) {
        const q = quads[active].top;
        const tx = (q[0][0] + q[2][0]) / 2;
        const ty = Math.min(...q.map((p) => p[1]));
        const half = tip.offsetWidth / 2;
        const cx = clamp(tx, half + 2, W - half - 2);
        tip.style.transform = `translate(${(cx - half).toFixed(1)}px, ${(ty - 8).toFixed(1)}px) translateY(-100%)`;
        tip.style.setProperty('--arrow', `${(tx - cx + half).toFixed(1)}px`);
      }
    }

    function tick(now) {
      raf = 0;
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const still = reduced();
      let moving = false;
      if (entered && t < 1) {
        t = still ? 1 : Math.min(1, t + (dt * 1000) / MORPH_MS);
        moving = true;
      }
      const ease = (r) => (still ? 1 : 1 - Math.exp(-dt * r));
      yaw += (yawGoal - yaw) * ease(12);
      elev += (elevGoal - elev) * ease(12);
      if (Math.abs(yawGoal - yaw) > 1e-4 || Math.abs(elevGoal - elev) > 1e-4) moving = true;
      else {
        yaw = yawGoal;
        elev = elevGoal;
      }
      for (let i = 0; i < n; i++) {
        const lg = i === active ? 1 : 0;
        const dg = level >= 0 && data.cells[i].level !== level ? 1 : 0;
        if (lift[i] !== lg) {
          lift[i] = Math.abs(lg - lift[i]) < 0.003 ? lg : lift[i] + (lg - lift[i]) * ease(16);
          moving = true;
        }
        if (dim[i] !== dg) {
          dim[i] = Math.abs(dg - dim[i]) < 0.003 ? dg : dim[i] + (dg - dim[i]) * ease(10);
          moving = true;
        }
      }
      draw();
      if (moving) raf = requestAnimationFrame(tick);
    }
    const kick = () => {
      if (raf) return;
      last = performance.now();
      raf = requestAnimationFrame(tick);
    };

    function describe(i) {
      const c = data.cells[i];
      return [c.count ? noun(c.count) : 'No steps', PERIODS[data.period].when(c)];
    }
    // the active bar is the hovered one, else the one tapped, clicked or reached by the keyboard
    function refresh() {
      const next = hovered >= 0 ? hovered : pinned;
      if (next === active) return;
      active = next;
      if (active >= 0) {
        const [a, b] = describe(active);
        tip.replaceChildren(el('b', '', a), el('span', '', ` · ${b}`));
      }
      tip.classList.toggle('is-shown', active >= 0);
      kick();
    }

    const inQuad = (q, x, y) => {
      let sign = 0;
      for (let j = 0; j < 4; j++) {
        const [ax, ay] = q[j];
        const [bx, by] = q[(j + 1) % 4];
        const cross = (bx - ax) * (y - ay) - (by - ay) * (x - ax);
        if (Math.abs(cross) < 1e-9) continue;
        const s = Math.sign(cross);
        if (!sign) sign = s;
        else if (s !== sign) return false;
      }
      return sign !== 0;
    };
    function hit(x, y) {
      for (let j = order.length - 1; j >= 0; j--) {
        const q = quads[order[j]];
        if (q && (inQuad(q.top, x, y) || (q.front && inQuad(q.front, x, y)) || (q.side && inQuad(q.side, x, y)))) return order[j];
      }
      return -1;
    }
    const at = (ev) => {
      const r = canvas.getBoundingClientRect();
      return [ev.clientX - r.left, ev.clientY - r.top];
    };
    const turning = () => t === 1;

    let drag = null;
    canvas.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0) return;
      drag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, yaw: yawGoal, elev: elevGoal, moved: false, mouse: ev.pointerType === 'mouse' };
      if (turning()) canvas.setPointerCapture(ev.pointerId);
    });
    canvas.addEventListener('pointermove', (ev) => {
      if (drag && turning() && ev.pointerId === drag.id) {
        const dx = ev.clientX - drag.x;
        const dy = ev.clientY - drag.y;
        if (drag.moved || Math.hypot(dx, dy) > 4) {
          drag.moved = true;
          yawGoal = clamp(drag.yaw + dx * 0.006, YAW_LIMIT[0] - baseYaw, YAW_LIMIT[1] - baseYaw);
          if (drag.mouse) elevGoal = clamp(drag.elev + dy * 0.004, ELEV_LIMIT[0] - ELEV, ELEV_LIMIT[1] - ELEV);
          canvas.style.cursor = 'grabbing';
          hovered = -1;
          refresh();
          kick();
          return;
        }
      }
      if (ev.pointerType !== 'mouse') return;
      const i = hit(...at(ev));
      if (i !== hovered) {
        hovered = i;
        refresh();
      }
    });
    canvas.addEventListener('pointerup', (ev) => {
      if (!drag || ev.pointerId !== drag.id) return;
      const moved = drag.moved;
      drag = null;
      if (canvas.hasPointerCapture(ev.pointerId)) canvas.releasePointerCapture(ev.pointerId);
      canvas.style.cursor = 'grab';
      if (moved) return;
      const i = hit(...at(ev));
      pinned = i === pinned ? -1 : i;
      if (ev.pointerType !== 'mouse') hovered = -1;
      refresh();
    });
    canvas.addEventListener('pointercancel', () => {
      drag = null;
    });
    canvas.addEventListener('pointerleave', () => {
      if (drag) return;
      hovered = -1;
      refresh();
    });
    canvas.addEventListener('dblclick', () => {
      yawGoal = 0;
      elevGoal = 0;
      kick();
    });
    // arrow keys walk the bars: left and right along the long side, up and down the short side; Home and End jump
    canvas.addEventListener('keydown', (ev) => {
      const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'Escape'];
      if (!keys.includes(ev.key) || !n) return;
      ev.preventDefault();
      if (ev.key === 'Escape') {
        pinned = hovered = -1;
        refresh();
        return;
      }
      const find = (col, row) => data.cells.findIndex((c) => c.col === col && c.row === row);
      let i = pinned >= 0 ? pinned : active >= 0 ? active : n - 1;
      if (pinned >= 0 || active >= 0) {
        const c = data.cells[i];
        const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key];
        if (move) {
          const next = find(c.col + move[0], c.row + move[1]);
          if (next >= 0) i = next;
        }
        if (ev.key === 'Home') i = 0;
        if (ev.key === 'End') i = n - 1;
      }
      pinned = i;
      hovered = -1;
      refresh();
      say.textContent = describe(pinned).join(', ');
    });
    canvas.addEventListener('blur', () => {
      pinned = -1;
      refresh();
    });
    canvas.style.cursor = 'grab';
    legend.addEventListener('mouseleave', () => {
      level = -1;
      kick();
    });
    swatches.forEach((b, i) => {
      const pick = () => {
        level = i;
        kick();
      };
      b.addEventListener('mouseenter', pick);
      b.addEventListener('focus', pick);
      b.addEventListener('blur', () => {
        level = -1;
        kick();
      });
      b.addEventListener('click', () => {
        level = level === i ? -1 : i;
        b.setAttribute('aria-pressed', String(level === i));
        kick();
      });
    });

    // the skyline rises out of the flat map the first time it is seen
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((x) => x.isIntersecting)) return;
      entered = true;
      kick();
      io.disconnect();
    }, { threshold: 0.35 });
    io.observe(stage);
    // measured a frame later, so the height the graph sets on its stage never feeds back into the same observation
    const ro = new ResizeObserver(() => requestAnimationFrame(() => {
      if (Math.round(stage.clientWidth) !== W || Math.ceil(stage.clientHeight) > Hmax) relayout();
    }));
    ro.observe(stage);

    function stat(name, value, unit, note) {
      const s = el('div', 'sky-stat');
      const v = el('p', 'sky-stat__value');
      v.append(el('span', 'sky-stat__num', value), el('span', 'sky-stat__unit', unit));
      s.append(el('p', 'sky-stat__label', name), v, el('p', 'sky-stat__note', note));
      return s;
    }
    const span = (a, b, year) => {
      const o = year ? { month: 'short', day: 'numeric', year: 'numeric' } : { month: 'short', day: 'numeric' };
      return a && b ? `${fmt(a, o)} – ${fmt(b, o)}` : '-';
    };
    const signature = () => JSON.stringify([data.period, data.first, data.cells.map((c) => c.count)]);

    /** Lays out the period again; the bars rise anew when what they show changed. */
    function render(rise) {
      const before = signature();
      data = layout(times, period, nowAt);
      const said = `${noun(data.total)} in the last 12 months`;
      const figures = [
        ['1 year total', data.total.toLocaleString('en-US'), data.total === 1 ? 'step' : 'steps', span(data.first, data.last, true)],
        ['Busiest day', String(data.top?.count ?? 0), (data.top?.count ?? 0) === 1 ? 'step' : 'steps', data.top ? PERIODS[period].when(data.top) : '-'],
        ['Longest streak', String(data.longest.days), data.longest.days === 1 ? 'day' : 'days', span(data.longest.from, data.longest.to)],
        ['Current streak', String(data.current.days), data.current.days === 1 ? 'day' : 'days', span(data.current.from, data.current.to)],
      ];
      row.replaceChildren(...figures.map((f) => stat(...f)));
      cornersTop.replaceChildren(stat(...figures[0]), stat(...figures[1]));
      cornersFoot.replaceChildren(stat(...figures[2]), stat(...figures[3]));
      canvas.setAttribute('aria-label', `${said}, one bar per day. Use the arrow keys to read the days.`);
      // a refresh with the same steps changes nothing on screen
      if (n && before === signature()) return;
      load();
      t = rise ? 0 : 1;
      relayout();
      kick();
    }
    return {
      setData(list, now = new Date()) {
        times = list;
        nowAt = +now;
        render(!n);
      },
      destroy() {
        if (raf) cancelAnimationFrame(raf);
        io.disconnect();
        ro.disconnect();
        root.remove();
      },
    };
  }

  return { mount, layout, heightOf, riseOf };
})();
