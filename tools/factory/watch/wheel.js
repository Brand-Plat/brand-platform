/* The Overview's stage wheel (T0-155): one wedge per blueprint stage, filled from the hub outward by its share of
   the busiest stage's value, in the dark navy and rim-lit blue of the page's dark cards. On first sight the wedges
   grow out of the hub one after another on a spring; hovering or focusing one lifts it, dims and softens the rest and
   shows its figure in the hub; a click or Enter pins it.
   API: Wheel.mount(host) -> { setData(segments, name), destroy() }, segments as [{ id, label, value, display, note }]:
   `value` sizes the wedge, `display` is what the wedge and hub print, `note` what the tooltip adds. */
(function () {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const VIEW = 360;
  const C = VIEW / 2;
  const R_IN = 22; // the hub
  const R_OUT = 162; // each wedge's recessed track
  const R_FILL = 148; // the fullest fill
  const GAP = 2.2; // between wedges, in view units
  const R_LABEL = 122;
  const SPRING = { k: 320, c: 25, m: 0.75 };
  const STAGGER = 0.03; // seconds between wedges as they grow in

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const f = (n) => n.toFixed(2);

  /** A wedge from rIn to rOut between two angles (degrees, 0 at the top, clockwise), its four corners rounded, with
   *  half the gap taken off each side. The path always has the same nine commands, so it can be redrawn every frame. */
  function sectorPath(rIn, rOut, startDeg, endDeg, halfGap, crIn, crOut) {
    const ro = Math.max(rIn + 2, rOut);
    const a1 = ((startDeg - 90) * Math.PI) / 180;
    const a2 = ((endDeg - 90) * Math.PI) / 180;
    const span = a2 - a1;
    const at = (r, a) => [C + r * Math.cos(a), C + r * Math.sin(a)];

    let co = Math.min(crOut, (ro - rIn) * 0.45, ro * span * 0.38);
    let ci = Math.min(crIn, (ro - rIn) * 0.45, rIn * span * 0.35);
    let rCo = ro - co;
    let offCo = Math.asin(Math.min(0.99, (halfGap + co) / Math.max(rCo, 1e-3)));
    if (offCo * 2 >= span) {
      co = Math.max(0.5, (ro * Math.sin(span / 2) - halfGap) / (1 + Math.sin(span / 2)));
      rCo = ro - co;
      offCo = Math.asin(Math.min(0.99, (halfGap + co) / Math.max(rCo, 1e-3)));
    }
    let rCi = rIn + ci;
    let offCi = Math.asin(Math.min(0.99, (halfGap + ci) / Math.max(rCi, 1e-3)));
    if (offCi * 2 >= span) {
      ci = Math.max(0.5, (rIn * Math.sin(span / 2) - halfGap) / (1 - Math.sin(span / 2)));
      rCi = rIn + ci;
      offCi = Math.asin(Math.min(0.99, (halfGap + ci) / Math.max(rCi, 1e-3)));
    }

    const outStart = at(ro, a1 + offCo);
    const outEnd = at(ro, a2 - offCo);
    const cO2 = at(rCo, a2 - offCo);
    const rad2Top = [cO2[0] - co * Math.sin(a2), cO2[1] + co * Math.cos(a2)];
    const cI2 = at(rCi, a2 - offCi);
    const rad2Bot = [cI2[0] - ci * Math.sin(a2), cI2[1] + ci * Math.cos(a2)];
    const inEnd = at(rIn, a2 - offCi);
    const inStart = at(rIn, a1 + offCi);
    const cI1 = at(rCi, a1 + offCi);
    const rad1Bot = [cI1[0] + ci * Math.sin(a1), cI1[1] - ci * Math.cos(a1)];
    const cO1 = at(rCo, a1 + offCo);
    const rad1Top = [cO1[0] + co * Math.sin(a1), cO1[1] - co * Math.cos(a1)];

    return [
      `M ${f(rad1Top[0])} ${f(rad1Top[1])}`,
      `A ${f(co)} ${f(co)} 0 0 1 ${f(outStart[0])} ${f(outStart[1])}`,
      `A ${f(ro)} ${f(ro)} 0 0 1 ${f(outEnd[0])} ${f(outEnd[1])}`,
      `A ${f(co)} ${f(co)} 0 0 1 ${f(rad2Top[0])} ${f(rad2Top[1])}`,
      `L ${f(rad2Bot[0])} ${f(rad2Bot[1])}`,
      `A ${f(ci)} ${f(ci)} 0 0 1 ${f(inEnd[0])} ${f(inEnd[1])}`,
      `A ${f(rIn)} ${f(rIn)} 0 0 0 ${f(inStart[0])} ${f(inStart[1])}`,
      `A ${f(ci)} ${f(ci)} 0 0 1 ${f(rad1Bot[0])} ${f(rad1Bot[1])}`,
      'Z',
    ].join(' ');
  }

  /** How far out a wedge fills: the hub plus its share of the busiest value. */
  const fillRadius = (value, max) => R_IN + (max > 0 ? clamp(value / max, 0, 1) : 0) * (R_FILL - R_IN);

  function svg(tag, attrs = {}, parent) {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
    if (parent) parent.append(n);
    return n;
  }
  function stops(grad, list) {
    for (const [offset, color, opacity = 1] of list) svg('stop', { offset, 'stop-color': color, 'stop-opacity': opacity }, grad);
  }

  let uidCount = 0;

  function mount(host) {
    const uid = `wh${++uidCount}`;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const root = document.createElement('div');
    root.className = 'wheel';
    const plot = svg('svg', { viewBox: `0 0 ${VIEW} ${VIEW}`, class: 'wheel__svg', role: 'group' }, root);
    const defs = svg('defs', {}, plot);
    const track = svg('radialGradient', { id: `${uid}-track`, gradientUnits: 'userSpaceOnUse', cx: C, cy: C, r: R_OUT }, defs);
    stops(track, [['0%', '#020612'], ['58%', '#03091a'], ['86%', '#071436'], ['100%', '#0d245c']]);
    const halo = svg('filter', { id: `${uid}-halo`, x: '-35%', y: '-35%', width: '170%', height: '170%' }, defs);
    svg('feGaussianBlur', { stdDeviation: 8 }, halo);
    const soft = svg('filter', { id: `${uid}-soft`, x: '-25%', y: '-25%', width: '150%', height: '150%' }, defs);
    svg('feGaussianBlur', { stdDeviation: 3.5 }, soft);

    const hub = document.createElement('div');
    hub.className = 'wheel__hub';
    hub.setAttribute('aria-hidden', 'true');
    const hubValue = document.createElement('b');
    const hubNote = document.createElement('span');
    hub.append(hubValue, hubNote);
    const live = document.createElement('p');
    live.className = 'sr-only';
    live.setAttribute('aria-live', 'polite');
    root.append(hub, live);
    host.append(root);

    let wedges = [];
    let max = 0;
    let hovered = null;
    let pinned = null;
    let raf = 0;
    let last = 0;
    let started = false;
    let since = 0; // seconds since the wedges began to grow

    const focusId = () => hovered ?? pinned;

    function build(segments) {
      for (const w of wedges) {
        w.g.remove();
        for (const d of w.defs) d.remove();
      }
      const step = 360 / Math.max(1, segments.length);
      wedges = segments.map((seg, i) => {
        const start = i * step;
        const end = start + step;
        const mid = ((start + step / 2 - 90) * Math.PI) / 180;
        const off = ((start + step * 0.64 - 90) * Math.PI) / 180; // the bloom sits a little past the middle
        const id = `${uid}-${i}`;
        const clip = svg('clipPath', { id: `${id}-clip` }, defs);
        const clipPath = svg('path', {}, clip);
        const base = svg('linearGradient', { id: `${id}-base`, gradientUnits: 'userSpaceOnUse' }, defs);
        stops(base, [['0%', '#020612'], ['38%', '#040c22'], ['68%', '#0d276b'], ['88%', '#2667ff'], ['100%', '#467dff']]);
        const bloom = svg('radialGradient', { id: `${id}-bloom`, gradientUnits: 'userSpaceOnUse' }, defs);
        stops(bloom, [['0%', '#c2ffff', 0.34], ['36%', '#467dff', 0.42], ['70%', '#2667ff', 0.18], ['100%', '#020612', 0]]);
        const rim = svg('linearGradient', { id: `${id}-rim`, gradientUnits: 'userSpaceOnUse' }, defs);
        stops(rim, [['0%', '#2667ff', 0.12], ['55%', '#2667ff', 0.48], ['88%', '#467dff', 0.9], ['100%', '#c2ffff', 0.95]]);
        const crisp = svg('linearGradient', { id: `${id}-crisp`, gradientUnits: 'userSpaceOnUse' }, defs);
        stops(crisp, [['0%', '#467dff', 0.08], ['62%', '#467dff', 0.32], ['90%', '#c2ffff', 0.78], ['100%', '#c2ffff', 1]]);

        const g = svg('g', { class: 'wheel__wedge', tabindex: 0, role: 'button', 'aria-pressed': 'false', 'aria-label': `${seg.label}: ${seg.note}` }, plot);
        svg('title', {}, g).textContent = `${seg.label}: ${seg.note}`;
        const glow = svg('path', { class: 'wheel__halo', fill: '#2667ff', filter: `url(#${uid}-halo)` }, g);
        const outer = svg('path', { class: 'wheel__track', fill: `url(#${uid}-track)` }, g);
        const lit = svg('g', { 'clip-path': `url(#${id}-clip)`, class: 'wheel__fill' }, g);
        const fill = svg('path', { fill: `url(#${id}-base)` }, lit);
        const bloomPath = svg('path', { fill: `url(#${id}-bloom)` }, lit);
        const rimPath = svg('path', { fill: 'none', stroke: `url(#${id}-rim)`, 'stroke-width': 11, filter: `url(#${uid}-soft)` }, lit);
        const crispPath = svg('path', { fill: 'none', stroke: `url(#${id}-crisp)`, 'stroke-width': 2 }, lit);
        const text = svg('g', { class: 'wheel__label' }, g);
        const num = svg('text', { x: 0, y: -3, 'text-anchor': 'middle', class: 'wheel__num' }, text);
        num.textContent = seg.display;
        const name = svg('text', { x: 0, y: 10.5, 'text-anchor': 'middle', class: 'wheel__name' }, text);
        name.textContent = seg.label;

        const w = {
          seg, i, start, end, mid, off, g, glow, outer, lit, text, num,
          paths: [clipPath, fill, bloomPath, rimPath, crispPath], base, bloom, rim, crisp,
          defs: [clip, base, bloom, rim, crisp],
          r: { fill: R_IN + 8, outer: R_OUT, label: R_LABEL }, v: { fill: 0, outer: 0, label: 0 },
        };
        const enter = () => setHover(w);
        g.addEventListener('pointerenter', enter);
        g.addEventListener('focus', enter);
        g.addEventListener('pointerleave', () => setHover(null));
        g.addEventListener('blur', () => setHover(null));
        g.addEventListener('click', () => pick(w));
        g.addEventListener('keydown', (ev) => {
          if (ev.key !== 'Enter' && ev.key !== ' ') return;
          ev.preventDefault();
          pick(w);
        });
        return w;
      });
      plot.setAttribute('aria-label', `${what}: ${segments.map((s) => `${s.label} ${s.display}`).join(', ')}`);
    }

    function targets(w) {
      const on = focusId() === w.seg.id;
      const grown = reduced || since >= w.i * STAGGER;
      const base = fillRadius(w.seg.value, max);
      return {
        fill: !grown ? R_IN + 8 : on && !reduced ? Math.min(R_OUT - 3, base + 6) : base,
        outer: on && !reduced ? R_OUT + 5 : R_OUT,
        label: on && !reduced ? R_LABEL + 3 : R_LABEL,
      };
    }

    function paint(w) {
      const half = GAP / 2;
      const fillD = sectorPath(R_IN, w.r.fill, w.start, w.end, half, 7, 12);
      for (const p of w.paths) p.setAttribute('d', fillD);
      w.glow.setAttribute('d', fillD);
      w.outer.setAttribute('d', sectorPath(R_IN, w.r.outer, w.start, w.end, half, 7, 14));
      // the gradients run along the wedge, from the hub to the edge of its fill
      const x1 = C + R_IN * Math.cos(w.mid);
      const y1 = C + R_IN * Math.sin(w.mid);
      const x2 = C + w.r.fill * Math.cos(w.mid);
      const y2 = C + w.r.fill * Math.sin(w.mid);
      for (const grad of [w.base, w.rim, w.crisp]) {
        grad.setAttribute('x1', f(x1));
        grad.setAttribute('y1', f(y1));
        grad.setAttribute('x2', f(x2));
        grad.setAttribute('y2', f(y2));
      }
      w.bloom.setAttribute('cx', f(C + w.r.fill * 0.94 * Math.cos(w.off)));
      w.bloom.setAttribute('cy', f(C + w.r.fill * 0.94 * Math.sin(w.off)));
      w.bloom.setAttribute('r', f(Math.max(36, (w.r.fill - R_IN) * 0.85)));
      w.text.setAttribute('transform', `translate(${f(C + w.r.label * Math.cos(w.mid))} ${f(C + w.r.label * Math.sin(w.mid))})`);
      w.lit.classList.toggle('is-empty', w.seg.value <= 0);
    }

    function frame(now) {
      raf = 0;
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      since += dt;
      let moving = since < wedges.length * STAGGER;
      for (const w of wedges) {
        const t = targets(w);
        for (const key of ['fill', 'outer', 'label']) {
          if (reduced) {
            w.r[key] = t[key];
            continue;
          }
          const x = w.r[key] - t[key];
          const a = (-SPRING.k * x - SPRING.c * w.v[key]) / SPRING.m;
          w.v[key] += a * dt;
          w.r[key] += w.v[key] * dt;
          if (Math.abs(w.r[key] - t[key]) > 0.05 || Math.abs(w.v[key]) > 0.05) moving = true;
          else {
            w.r[key] = t[key];
            w.v[key] = 0;
          }
        }
        paint(w);
      }
      if (moving) raf = requestAnimationFrame(frame);
    }
    function kick() {
      if (raf || !started) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }

    function refocus() {
      const id = focusId();
      const on = wedges.find((w) => w.seg.id === id);
      for (const w of wedges) {
        w.g.classList.toggle('is-on', w === on);
        w.g.classList.toggle('is-dim', Boolean(on) && w !== on);
        w.g.setAttribute('aria-pressed', String(pinned === w.seg.id));
      }
      hub.classList.toggle('is-shown', Boolean(on));
      if (on) {
        hubValue.textContent = on.seg.display;
        hubNote.textContent = on.seg.label;
        live.textContent = `${on.seg.label}: ${on.seg.note}`;
      }
      kick();
    }
    function setHover(w) {
      hovered = w ? w.seg.id : null;
      refocus();
    }
    function pick(w) {
      pinned = pinned === w.seg.id ? null : w.seg.id;
      refocus();
    }

    // the wedges grow in the first time the wheel is seen
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      started = true;
      since = 0;
      kick();
      io.disconnect();
    }, { threshold: 0.3 });
    io.observe(root);

    let signature = '';
    let what = 'By stage';
    return {
      setData(segments, name = 'By stage') {
        what = name;
        const sig = JSON.stringify(segments);
        if (sig === signature) return;
        const same = wedges.length === segments.length && wedges.every((w, i) => w.seg.id === segments[i].id);
        signature = sig;
        max = Math.max(0, ...segments.map((s) => s.value));
        if (same) {
          // a new count only moves the fill: the wedges spring to their new size
          wedges.forEach((w, i) => {
            w.seg = segments[i];
            w.num.textContent = w.seg.display;
            w.g.setAttribute('aria-label', `${w.seg.label}: ${w.seg.note}`);
            w.g.querySelector('title').textContent = `${w.seg.label}: ${w.seg.note}`;
          });
        } else build(segments);
        for (const w of wedges) paint(w);
        refocus();
      },
      destroy() {
        if (raf) cancelAnimationFrame(raf);
        io.disconnect();
        root.remove();
      },
    };
  }

  window.Wheel = { mount, sectorPath, fillRadius };
})();
