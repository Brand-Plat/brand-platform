/* The Metrics tiles (T0-155): one figure per tile, a title and a line under it, the number with its unit and a small
   glyph beside it, and a strip along the bottom that shows the figure run by run or as a position between two ends.
   Written for this page; laid out by the .mt rules in style.css.

   MetricTiles.tile(data) -> { el, update(data), destroy() }
     title, subtitle
     value          a number, a string such as "94.30" or "0:15" (hours:minutes), or "-" for none yet; numbers and
                    times count up from zero when the tile first shows
     prefix, suffix text right before and after the number ("$", "M")
     unit           a word under the glyph
     icon           a glyph name from GLYPHS
     visual         the bottom strip, every position a fraction from 0 to 1:
                    { type: 'slider', value, mode: 'fill' | 'glow', labels } ticks with a marker at value
                    { type: 'steps', data, labels }   a stepped area, one step per run
                    { type: 'dots', data, labels }    one dot per run, sized by value; null leaves a faint mark
                    { type: 'rise', value, labels }   a bar climbing in four steps to value
     delay          ms before the tile's intro, so a row ripples in */
window.MetricTiles = (() => {
  const COUNT_MS = 900;
  const TICKS = 44;
  const SLOTS = 15;
  const NS = 'http://www.w3.org/2000/svg';

  // 24 by 24 outline glyphs, drawn for this page
  const GLYPHS = {
    spark: 'M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M18 6l-2.5 2.5M8.5 15.5L6 18',
    bolt: 'M13 2L5 14h6l-1 8 8-12h-6z',
    flame: 'M12 21c-4 0-6-2.6-6-6 0-3.5 3-5.5 3-9 2 1 3.5 3 3.5 5 1-1 1.5-2 1.5-3.5 2 1.7 4 4.5 4 7.5 0 3.4-2 6-6 6z',
    moon: 'M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z',
    clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
    pulse: 'M3 12h4l2-5 4 10 2-5h6',
    heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
    battery: 'M4 8h13v8H4zM20 11v2',
    drop: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z',
  };

  const clamp01 = (v) => Math.min(1, Math.max(0, Number(v) || 0));
  const easeOut = (t) => 1 - (1 - t) ** 3;
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function svg(tag, attrs = {}) {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
    return n;
  }
  function glyph(name) {
    const d = GLYPHS[name];
    if (!d) return null;
    const s = svg('svg', { viewBox: '0 0 24 24', class: 'mt-glyph', 'aria-hidden': 'true' });
    s.append(svg('path', { d, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
    return s;
  }

  /** How a value counts: a number with its decimals, an h:mm time, or text that is shown as it is. */
  function parse(value) {
    const text = String(value ?? '');
    const time = /^(\d+):(\d{2})$/.exec(text);
    if (time) return { kind: 'time', n: Number(time[1]) * 60 + Number(time[2]), text };
    if (/^-?\d+(\.\d+)?$/.test(text)) return { kind: 'num', n: Number(text), dec: (text.split('.')[1] ?? '').length, text };
    return { kind: 'text', text };
  }
  function show(p, n) {
    if (p.kind === 'time') return `${Math.floor(n / 60)}:${String(Math.round(n) % 60).padStart(2, '0')}`;
    if (p.kind === 'num') return n.toFixed(p.dec);
    return p.text;
  }

  /* The bottom strips. Each is built at full size; the tile's intro uncovers it from the left (.mt-strip clip). */
  function strip(v) {
    const box = el('div', `mt-strip mt-strip--${v.type}`);
    box.setAttribute('aria-hidden', 'true');
    if (v.type === 'slider') {
      const at = clamp01(v.value);
      const n = v.ticks ?? TICKS;
      for (let i = 0; i < n; i++) {
        const x = i / (n - 1);
        const t = el('span', 'mt-tick');
        // fill lights every tick up to the marker; glow lights the ticks near it, fading with distance
        const lit = v.mode === 'fill' ? (x <= at ? 1 : 0) : Math.max(0, 1 - Math.abs(x - at) / 0.18);
        if (lit > 0) {
          t.classList.add('is-lit');
          t.style.opacity = String(0.25 + lit * 0.75);
        }
        box.append(t);
      }
      const marker = el('span', 'mt-marker');
      marker.style.left = `${at * 100}%`;
      box.append(marker);
      return box;
    }
    if (v.type === 'dots') {
      const data = [...(v.data ?? [])];
      const slots = Math.max(v.slots ?? SLOTS, data.length);
      for (let i = 0; i < slots; i++) {
        const cell = el('span', 'mt-slot');
        const d = data[i];
        if (d == null) cell.classList.add('is-empty');
        else {
          const dot = el('i');
          const size = 3 + clamp01(d) * 7;
          dot.style.width = `${size}px`;
          dot.style.height = `${size}px`;
          cell.append(dot);
        }
        box.append(cell);
      }
      return box;
    }
    // steps and rise: an area drawn in a 100-wide box stretched to the strip, so the steps share the width evenly
    const s = svg('svg', { viewBox: '0 0 100 10', preserveAspectRatio: 'none' });
    let d;
    if (v.type === 'steps') {
      const data = (v.data ?? []).map(clamp01);
      const n = Math.max(1, data.length);
      d = 'M0 10';
      data.forEach((h, i) => {
        const y = 10 - Math.max(0.12, h) * 10;
        d += ` L${(i / n) * 100} ${y} L${((i + 1) / n) * 100} ${y}`;
      });
      d += ' L100 10 Z';
    } else {
      const to = clamp01(v.value) * 100;
      const steps = [0.25, 0.45, 0.7, 1];
      d = 'M0 10';
      steps.forEach((h, i) => {
        const y = 10 - h * 10;
        d += ` L${(i / 4) * to} ${y} L${((i + 1) / 4) * to} ${y}`;
      });
      d += ` L${to} 10 Z`;
    }
    s.append(svg('line', { x1: 0, y1: 9.75, x2: 100, y2: 9.75, class: 'mt-base', 'vector-effect': 'non-scaling-stroke' }));
    s.append(svg('path', { d, class: 'mt-area' }));
    box.append(s);
    return box;
  }

  function tile(initial) {
    let data = { ...initial };
    let raf = 0;
    const root = el('article', 'mt');
    const head = el('div', 'mt-head');
    const title = el('h3', 'mt-title');
    const sub = el('p', 'mt-sub');
    head.append(title, sub);
    const row = el('div', 'mt-row');
    const number = el('p', 'mt-value');
    const side = el('div', 'mt-side');
    side.setAttribute('aria-hidden', 'true');
    row.append(number, side);
    const foot = el('div', 'mt-foot');
    root.append(head, row, foot);

    function count(p, from) {
      if (raf) cancelAnimationFrame(raf);
      const text = (n) => `${data.prefix ?? ''}${show(p, n)}${data.suffix ?? ''}`;
      if (p.kind === 'text' || reduced()) {
        number.textContent = text(p.n);
        return;
      }
      const start = performance.now() + (data.delay ?? 0);
      const step = (now) => {
        const t = Math.min(1, Math.max(0, (now - start) / COUNT_MS));
        number.textContent = text(from + (p.n - from) * easeOut(t));
        raf = t < 1 ? requestAnimationFrame(step) : 0;
      };
      number.textContent = text(from);
      raf = requestAnimationFrame(step);
    }

    let shown = null;
    function render(first) {
      title.textContent = data.title ?? '';
      title.title = data.title ?? '';
      sub.textContent = data.subtitle ?? '';
      const p = parse(data.value);
      const unit = data.unit ? el('span', 'mt-unit', data.unit) : null;
      side.replaceChildren(...[glyph(data.icon), unit].filter(Boolean));
      root.setAttribute('aria-label', `${data.title}${data.subtitle ? `, ${data.subtitle}` : ''}: ${data.prefix ?? ''}${p.text}${data.suffix ?? ''}${data.unit ? ` ${data.unit}` : ''}`);
      if (first || !shown || shown.text !== p.text) count(p, first || !shown || shown.kind !== p.kind ? 0 : shown.n ?? 0);
      shown = p;
      const v = data.visual;
      const labels = v?.labels ? [el('span', '', v.labels[0]), el('span', '', v.labels[1])] : [];
      const lab = el('div', 'mt-labels');
      lab.append(...labels);
      foot.replaceChildren(...(v ? [strip(v), lab] : []));
    }

    render(true);
    // the intro: the strip uncovers from the left after the tile's delay; nothing moves under reduced motion
    root.style.setProperty('--mt-delay', `${data.delay ?? 0}ms`);
    if (!reduced()) requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('is-in')));
    else root.classList.add('is-in');

    return {
      el: root,
      update(next) {
        data = { ...data, ...next };
        render(false);
      },
      destroy() {
        if (raf) cancelAnimationFrame(raf);
        root.remove();
      },
    };
  }

  return { tile, parse, show };
})();
