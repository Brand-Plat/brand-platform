/* The Agent time card (T0-155): a dark glowing card with one series drawn as a soft line, its peak marked, a headline
   number below that counts up, and a menu that narrows the series. Written for this page.

   PeakChart.mount(host, props) -> { width, height, update(props), destroy() }
     data, labels            the series, oldest first, and a label per point for the hover readout
     value, valueSuffix, decimals, formatValue   the headline number, and how a point's value reads on hover
     title, caption, updatedText                 text above and below the number, and in the top-left corner
     periods, period, onPeriodChange             the menu in the top-right corner
     width, height, radius   the card's size and corners, in px
     flip, wash              flip puts the glow at the top instead of the bottom; wash lays a colour down from the top
     valueSize               the number's font size; valueGradient [top, bottom] colours its text, where 'field' is the
                             card's own colour behind the number's foot
     controlRadius           the corners of the menu button and menu
     font                    the font stack
   PeakChart.paintField({ width, height, radius, flip, wash }) -> { canvas }: the card's background alone, for another
   card that should glow the same way.

   A new series morphs the line, a new value counts to it, and reduced motion shows the end state at once. */
window.PeakChart = (() => {
  const BASE_TOP = [3, 7, 18]; // the field's navy, top and bottom
  const BASE_BOTTOM = [6, 14, 36];
  const GLOW = [34, 96, 255]; // the glow, the rim and the line are this blue, lighter or softer
  const SAMPLES = 160; // points the line is resampled to, so two series of different lengths can morph
  const DRAW_MS = 1400;
  const MORPH_MS = 700;
  const COUNT_MS = 1100;

  const rgba = ([r, g, b], a) => `rgba(${r},${g},${b},${a})`;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const easeOut = (t) => 1 - (1 - t) ** 3;
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dprOf = () => Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  function hexRgb(hex) {
    const h = hex.replace('#', '');
    const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h;
    return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
  }
  function canvasOf(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }
  function roundRect(ctx, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, Math.min(r, w / 2, h / 2));
  }

  /* The background, glow at the bottom (before any flip): navy, an elliptical blue glow rising from the bottom edge,
     a softer haze to one side, a bright thin rim hugging the bottom edge, and a fine grain so the gradient does not
     band. Drawn at device pixels. */
  function paintField({ width, height, radius = 22, flip = false, wash }) {
    const dpr = dprOf();
    const w = Math.round(width * dpr);
    const h = Math.round(height * dpr);
    const r = radius * dpr;
    const field = canvasOf(w, h);
    const ctx = field.getContext('2d');
    roundRect(ctx, w, h, r);
    ctx.clip();

    const base = ctx.createLinearGradient(0, 0, 0, h);
    base.addColorStop(0, rgba(BASE_TOP, 1));
    base.addColorStop(1, rgba(BASE_BOTTOM, 1));
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);

    // the main glow: an ellipse wider than the card, centred just below its bottom edge
    ctx.save();
    ctx.translate(w * 0.5, h * 1.02);
    ctx.scale(1, 0.42);
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, w * 0.95);
    glow.addColorStop(0, rgba(GLOW, 0.95));
    glow.addColorStop(0.35, rgba(GLOW, 0.5));
    glow.addColorStop(0.7, rgba(GLOW, 0.12));
    glow.addColorStop(1, rgba(GLOW, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(-w, -h * 3, w * 2, h * 6);
    ctx.restore();

    // a softer haze to the right, so the light is not perfectly symmetrical
    const haze = ctx.createRadialGradient(w * 0.82, h * 0.78, 0, w * 0.82, h * 0.78, w * 0.5);
    haze.addColorStop(0, rgba([70, 130, 255], 0.22));
    haze.addColorStop(1, rgba([70, 130, 255], 0));
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, w, h);

    // the rim: a thin band of pale light along the bottom edge, brightest in the middle, fading up and to the sides
    const rimH = Math.max(6 * dpr, h * 0.05);
    const rim = canvasOf(w, rimH);
    const rc = rim.getContext('2d');
    const up = rc.createLinearGradient(0, rimH, 0, 0);
    up.addColorStop(0, rgba([196, 222, 255], 0.95));
    up.addColorStop(0.25, rgba([120, 170, 255], 0.55));
    up.addColorStop(1, rgba([120, 170, 255], 0));
    rc.fillStyle = up;
    rc.fillRect(0, 0, w, rimH);
    rc.globalCompositeOperation = 'destination-in';
    const across = rc.createLinearGradient(0, 0, w, 0);
    across.addColorStop(0, 'rgba(0,0,0,0.15)');
    across.addColorStop(0.5, 'rgba(0,0,0,1)');
    across.addColorStop(1, 'rgba(0,0,0,0.15)');
    rc.fillStyle = across;
    rc.fillRect(0, 0, w, rimH);
    ctx.drawImage(rim, 0, h - rimH);

    // grain: a few per cent of light and dark specks, from a fixed seed so the card looks the same on every paint
    const img = ctx.getImageData(0, 0, w, h);
    let seed = 0x2f6bff;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < img.data.length; i += 4) {
      const n = (rand() - 0.5) * 9;
      img.data[i] = clamp(img.data[i] + n, 0, 255);
      img.data[i + 1] = clamp(img.data[i + 1] + n, 0, 255);
      img.data[i + 2] = clamp(img.data[i + 2] + n, 0, 255);
    }
    ctx.putImageData(img, 0, 0);

    let canvas = field;
    if (flip) {
      canvas = canvasOf(w, h);
      const fc = canvas.getContext('2d');
      fc.translate(0, h);
      fc.scale(1, -1);
      fc.drawImage(field, 0, 0);
    }
    if (wash) {
      const c = canvas.getContext('2d');
      // a flipped canvas's context still holds the flip; the wash always runs from the top
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.save();
      roundRect(c, w, h, r);
      c.clip();
      const g = c.createLinearGradient(0, 0, 0, h);
      const tone = hexRgb(wash);
      g.addColorStop(0, rgba(tone, 0.92));
      g.addColorStop(0.3, rgba(tone, 0.5));
      g.addColorStop(0.62, rgba(tone, 0));
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      c.restore();
    }
    // the canvas is in device pixels; whoever places it sizes it (the page's .glow__field fills its card)
    return { canvas };
  }

  /** The colour of the painted field at a point (in css px), averaged over a small square, as an rgb() string. */
  function fieldColour(canvas, x, y) {
    const dpr = dprOf();
    const size = 6;
    const px = clamp(Math.round(x * dpr) - size / 2, 0, canvas.width - size);
    const py = clamp(Math.round(y * dpr) - size / 2, 0, canvas.height - size);
    const d = canvas.getContext('2d').getImageData(px, py, size, size).data;
    const sum = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += d[i + k];
    const n = d.length / 4;
    return `rgb(${sum.map((s) => Math.round(s / n)).join(',')})`;
  }

  /* A monotone cubic through the points (Fritsch and Carlson), resampled to SAMPLES heights in 0..1, where 1 is the
     top of the plot. A monotone curve never overshoots its points, so a quiet run never dips below zero. */
  function resample(data) {
    const ys = data.length ? data.map(Number) : [0];
    if (ys.length === 1) ys.push(ys[0]);
    const lo = Math.min(...ys);
    const hi = Math.max(...ys);
    const span = hi - lo;
    const norm = ys.map((v) => (span ? 0.08 + ((v - lo) / span) * 0.84 : 0.5));
    const n = norm.length;
    const slope = [];
    for (let i = 0; i < n - 1; i++) slope.push(norm[i + 1] - norm[i]);
    const m = [slope[0]];
    for (let i = 1; i < n - 1; i++) m.push(slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2);
    m.push(slope[n - 2]);
    for (let i = 0; i < n - 1; i++) {
      if (slope[i] === 0) {
        m[i] = 0;
        m[i + 1] = 0;
        continue;
      }
      const a = m[i] / slope[i];
      const b = m[i + 1] / slope[i];
      const s = a * a + b * b;
      if (s > 9) {
        const t = 3 / Math.sqrt(s);
        m[i] = t * a * slope[i];
        m[i + 1] = t * b * slope[i];
      }
    }
    const out = new Float32Array(SAMPLES);
    for (let j = 0; j < SAMPLES; j++) {
      const x = (j / (SAMPLES - 1)) * (n - 1);
      const i = Math.min(n - 2, Math.floor(x));
      const t = x - i;
      const t2 = t * t;
      const t3 = t2 * t;
      out[j] = (2 * t3 - 3 * t2 + 1) * norm[i] + (t3 - 2 * t2 + t) * m[i] + (-2 * t3 + 3 * t2) * norm[i + 1] + (t3 - t2) * m[i + 1];
    }
    let peak = 0;
    for (let i = 1; i < ys.length; i++) if (ys[i] >= ys[peak]) peak = i;
    return { ys: out, norm, peak, count: data.length };
  }

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function mount(host, initial) {
    let props = { ...initial };
    const width = Math.round(props.width);
    const height = Math.round(props.height ?? width * 1.2);
    const radius = props.radius ?? 22;
    const pad = Math.round(clamp(width * 0.075, 18, 40));
    // the plot: the full width of the card, in the upper half
    const plot = { x0: 0, x1: width, y0: height * 0.16, y1: height * 0.5 };

    const root = el('div', 'pk');
    root.style.width = `${width}px`;
    root.style.height = `${height}px`;
    root.style.borderRadius = `${radius}px`;
    // the page's own font unless the caller names another
    if (props.font) root.style.fontFamily = `${props.font}, var(--font)`;

    const { canvas: field } = paintField({ width, height, radius, flip: props.flip, wash: props.wash });
    field.style.width = `${width}px`;
    field.style.height = `${height}px`;
    field.className = 'pk-layer';
    field.setAttribute('aria-hidden', 'true');
    const grid = canvasOf(width * dprOf(), height * dprOf());
    grid.className = 'pk-layer';
    grid.style.width = `${width}px`;
    grid.style.height = `${height}px`;
    grid.setAttribute('aria-hidden', 'true');
    const line = canvasOf(width * dprOf(), height * dprOf());
    line.className = 'pk-layer';
    line.style.width = `${width}px`;
    line.style.height = `${height}px`;
    line.setAttribute('aria-hidden', 'true');
    drawGrid(grid);

    const updated = el('p', 'pk-updated');
    updated.style.left = `${pad}px`;
    updated.style.top = `${pad}px`;
    const pill = el('button', 'pk-period');
    pill.type = 'button';
    pill.setAttribute('aria-haspopup', 'listbox');
    pill.setAttribute('aria-expanded', 'false');
    pill.style.right = `${pad}px`;
    pill.style.top = `${pad - 8}px`;
    const pillText = el('span');
    const chevron = el('span', 'pk-chevron icon');
    chevron.style.setProperty('--icon', 'url("/icons/chevron-down.svg")');
    chevron.setAttribute('aria-hidden', 'true');
    pill.append(pillText, chevron);
    const menu = el('div', 'pk-menu');
    menu.setAttribute('role', 'listbox');
    menu.setAttribute('aria-label', 'Period');
    menu.hidden = true;
    menu.style.right = `${pad}px`;
    menu.style.top = `${pad + 34}px`;
    if (props.controlRadius) {
      pill.style.borderRadius = `${props.controlRadius}px`;
      menu.style.borderRadius = `${props.controlRadius}px`;
    }

    const dot = el('span', 'pk-dot');
    dot.setAttribute('aria-hidden', 'true');
    const guide = el('span', 'pk-guide');
    guide.setAttribute('aria-hidden', 'true');
    const read = el('div', 'pk-read');
    read.setAttribute('aria-hidden', 'true');
    const readValue = el('b');
    const readLabel = el('span');
    read.append(readValue, readLabel);
    const hit = el('div', 'pk-hit');
    hit.style.left = `${plot.x0}px`;
    hit.style.top = `${plot.y0 - 16}px`;
    hit.style.width = `${plot.x1 - plot.x0}px`;
    hit.style.height = `${plot.y1 - plot.y0 + 32}px`;

    const block = el('div', 'pk-block');
    block.style.bottom = `${Math.round(pad * 0.9)}px`;
    const title = el('p', 'pk-title');
    const number = el('p', 'pk-value');
    const digits = el('span');
    const suffix = el('span', 'pk-suffix');
    number.append(digits, suffix);
    if (props.valueSize) number.style.fontSize = `${props.valueSize}px`;
    const caption = el('p', 'pk-caption');
    block.append(title, number, caption);

    root.append(field, grid, line, dot, guide, hit, read, updated, pill, menu, block);
    host.replaceChildren(root);

    // the number's text runs from its top colour to the field's own colour at its foot
    if (props.valueGradient) {
      const [top, bottom] = props.valueGradient;
      const size = props.valueSize ?? 96;
      const foot = height - pad * 0.9 - (caption.offsetHeight || 20) - size * 0.1;
      const end = bottom === 'field' ? fieldColour(field, width / 2, foot) : bottom;
      number.style.backgroundImage = `linear-gradient(180deg, ${top} 18%, ${end} 100%)`;
      number.classList.add('is-gradient');
    }

    let curve = resample(props.data ?? []);
    let from = null; // the curve being morphed away from
    let drawn = reduced() ? 1 : 0;
    let morph = 1;
    let shownValue = reduced() ? props.value : 0;
    let countFrom = 0;
    let countT = reduced() ? 1 : 0;
    let raf = 0;
    let last = performance.now();
    let open = false;
    // the dot rests on the peak; while the pointer is over the plot it glides along the line to the pointer
    let dotX = null;
    let dotTarget = null;
    let glide = 0;
    const INSET = 12;

    const xAt = (j) => plot.x0 + (j / (SAMPLES - 1)) * (plot.x1 - plot.x0);
    const yAt = (v) => plot.y1 - v * (plot.y1 - plot.y0);
    function heights() {
      if (!from || morph >= 1) return curve.ys;
      const t = easeInOut(morph);
      const ys = new Float32Array(SAMPLES);
      for (let j = 0; j < SAMPLES; j++) ys[j] = from.ys[j] + (curve.ys[j] - from.ys[j]) * t;
      return ys;
    }
    function pointOf(i, ys = curve.ys) {
      const n = Math.max(1, curve.count - 1);
      const j = Math.round((i / n) * (SAMPLES - 1));
      return { x: xAt(j), y: yAt(ys[clamp(j, 0, SAMPLES - 1)]) };
    }

    function drawGrid(c) {
      const dpr = dprOf();
      const ctx = c.getContext('2d');
      ctx.scale(dpr, dpr);
      const cell = Math.round(width / 11);
      const top = height * 0.42;
      for (let x = (width % cell) / 2; x <= width; x += cell) {
        const g = ctx.createLinearGradient(0, top, 0, height);
        g.addColorStop(0, 'rgba(120,165,255,0)');
        g.addColorStop(1, 'rgba(120,165,255,0.16)');
        ctx.strokeStyle = g;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(Math.round(x) + 0.5, top);
        ctx.lineTo(Math.round(x) + 0.5, height);
        ctx.stroke();
      }
      for (let y = height - cell; y > top; y -= cell) {
        ctx.strokeStyle = `rgba(120,165,255,${(0.16 * (y - top)) / (height - top)})`;
        ctx.beginPath();
        ctx.moveTo(0, Math.round(y) + 0.5);
        ctx.lineTo(width, Math.round(y) + 0.5);
        ctx.stroke();
      }
    }

    function drawLine() {
      const dpr = dprOf();
      const ctx = line.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      const ys = heights();
      const reach = plot.x0 + (plot.x1 - plot.x0) * easeOut(drawn);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, reach, height);
      ctx.clip();
      const path = new Path2D();
      for (let j = 0; j < SAMPLES; j++) (j ? path.lineTo.bind(path) : path.moveTo.bind(path))(xAt(j), yAt(ys[j]));
      // a soft fill under the line
      const area = new Path2D(path);
      area.lineTo(plot.x1, plot.y1 + (height - plot.y1) * 0.35);
      area.lineTo(plot.x0, plot.y1 + (height - plot.y1) * 0.35);
      area.closePath();
      const fill = ctx.createLinearGradient(0, plot.y0, 0, plot.y1 + (height - plot.y1) * 0.35);
      fill.addColorStop(0, 'rgba(110,160,255,0.22)');
      fill.addColorStop(1, 'rgba(110,160,255,0)');
      ctx.fillStyle = fill;
      ctx.fill(area);
      // the line, lighter towards the newest run, with a glow under it
      const stroke = ctx.createLinearGradient(plot.x0, 0, plot.x1, 0);
      stroke.addColorStop(0, 'rgba(140,180,255,0.35)');
      stroke.addColorStop(0.6, 'rgba(150,190,255,0.8)');
      stroke.addColorStop(1, 'rgba(205,225,255,1)');
      ctx.shadowColor = 'rgba(70,130,255,0.9)';
      ctx.shadowBlur = 12;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2.4;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke(path);
      ctx.restore();

      // the peak's dot appears once the line has reached it
      if (dotTarget == null) dotX = restX();
      placeDot(ys);
      dot.classList.toggle('is-shown', dotTarget != null || reach >= dotX - 1);
    }
    /** Where the dot rests: the peak, a little inside either end of the card so the whole dot shows. */
    const restX = () => clamp(pointOf(curve.peak).x, INSET, width - INSET);
    /** The dot on the line at dotX, between samples. */
    function placeDot(ys = heights()) {
      const f = clamp((dotX - plot.x0) / (plot.x1 - plot.x0), 0, 1) * (SAMPLES - 1);
      const j = Math.min(SAMPLES - 2, Math.floor(f));
      const y = yAt(ys[j] + (ys[j + 1] - ys[j]) * (f - j));
      dot.style.transform = `translate(${dotX}px, ${y}px)`;
      return y;
    }
    // eases dotX to its target, so the dot slides along the curve instead of jumping
    function glideTo(target) {
      dotTarget = target;
      if (reduced()) {
        dotX = target ?? restX();
        placeDot();
        return;
      }
      if (glide) return;
      let last = performance.now();
      const step = (now) => {
        const goal = dotTarget ?? restX();
        dotX += (goal - dotX) * (1 - Math.exp(-(now - last) / 70));
        last = now;
        if (Math.abs(goal - dotX) < 0.3) dotX = goal;
        placeDot();
        glide = dotX === goal ? 0 : requestAnimationFrame(step);
      };
      glide = requestAnimationFrame(step);
    }

    const format = (v) => (props.formatValue ? props.formatValue(v) : `${Math.round(v)}${props.valueSuffix ?? ''}`);
    function drawNumber() {
      const d = props.decimals ?? 0;
      const v = countFrom + (props.value - countFrom) * easeOut(countT);
      shownValue = v;
      digits.textContent = v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
    }

    function frame(now) {
      raf = 0;
      const dt = Math.min(64, now - last);
      last = now;
      if (drawn < 1) drawn = Math.min(1, drawn + dt / DRAW_MS);
      if (morph < 1) morph = Math.min(1, morph + dt / MORPH_MS);
      if (countT < 1) countT = Math.min(1, countT + dt / COUNT_MS);
      drawLine();
      drawNumber();
      if (drawn < 1 || morph < 1 || countT < 1) raf = requestAnimationFrame(frame);
    }
    const kick = () => {
      if (raf) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };

    function setOpen(next) {
      open = next;
      menu.hidden = !open;
      pill.setAttribute('aria-expanded', String(open));
      if (open) menu.querySelector('[aria-selected="true"]')?.focus();
    }
    pill.addEventListener('click', () => setOpen(!open));
    const outside = (ev) => {
      if (open && !menu.contains(ev.target) && !pill.contains(ev.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    root.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && open) {
        setOpen(false);
        pill.focus();
      }
      if (open && (ev.key === 'ArrowDown' || ev.key === 'ArrowUp')) {
        const items = [...menu.children];
        const i = items.indexOf(document.activeElement);
        items[clamp(i + (ev.key === 'ArrowDown' ? 1 : -1), 0, items.length - 1)]?.focus();
        ev.preventDefault();
      }
    });

    function renderText() {
      updated.textContent = props.updatedText ?? '';
      title.textContent = props.title ?? '';
      caption.textContent = props.caption ?? '';
      suffix.textContent = props.valueSuffix ?? '';
      const periods = props.periods ?? [];
      pill.hidden = periods.length === 0;
      pillText.textContent = props.period ?? periods[0] ?? '';
      menu.replaceChildren(
        ...periods.map((p) => {
          const b = el('button', 'pk-option', p);
          b.type = 'button';
          b.setAttribute('role', 'option');
          b.setAttribute('aria-selected', String(p === props.period));
          b.addEventListener('click', () => {
            setOpen(false);
            pill.focus();
            if (p !== props.period) props.onPeriodChange?.(p);
          });
          return b;
        }),
      );
      root.setAttribute('aria-label', `${props.title ?? ''}: ${format(props.value ?? 0)}. ${props.caption ?? ''}`);
    }

    // hover: the dot slides along the line under the pointer, with a guide line through it and the nearest run's
    // value and label beside it
    function hover(ev) {
      if (!curve.count) return;
      const r = hit.getBoundingClientRect();
      const x = clamp(plot.x0 + ((ev.clientX - r.left) / r.width) * (plot.x1 - plot.x0), INSET, width - INSET);
      const i = Math.round(((x - plot.x0) / (plot.x1 - plot.x0)) * Math.max(0, curve.count - 1));
      if (dotX == null) dotX = restX();
      glideTo(x);
      dot.classList.add('is-shown');
      const p = { x, y: placeDot() };
      guide.style.transform = `translateX(${x}px)`;
      guide.style.top = `${plot.y0 - 10}px`;
      guide.style.height = `${plot.y1 - plot.y0 + 20}px`;
      readValue.textContent = format(Number(props.data?.[i] ?? 0));
      readLabel.textContent = props.labels?.[i] ?? '';
      const left = clamp(p.x + 12, 8, width - 8 - read.offsetWidth);
      read.style.transform = `translate(${p.x + 12 + read.offsetWidth > width - 8 ? p.x - 12 - read.offsetWidth : left}px, ${Math.max(8, p.y - 44)}px)`;
      root.classList.add('is-hovering');
    }
    hit.addEventListener('pointermove', hover);
    hit.addEventListener('pointerdown', hover);
    hit.addEventListener('pointerleave', () => {
      root.classList.remove('is-hovering');
      glideTo(null);
    });

    renderText();
    drawNumber();
    if (reduced()) drawLine();
    else kick();

    return {
      width,
      height,
      update(next) {
        const before = { data: (props.data ?? []).join(','), value: props.value };
        props = { ...props, ...next };
        if ((props.data ?? []).join(',') !== before.data) {
          from = { ys: heights() };
          curve = resample(props.data ?? []);
          morph = reduced() ? 1 : 0;
        }
        if (props.value !== before.value) {
          countFrom = shownValue;
          countT = reduced() ? 1 : 0;
        }
        renderText();
        drawNumber();
        if (reduced()) drawLine();
        else kick();
      },
      destroy() {
        if (raf) cancelAnimationFrame(raf);
        if (glide) cancelAnimationFrame(glide);
        document.removeEventListener('pointerdown', outside);
        root.remove();
      },
    };
  }

  return { mount, paintField, resample };
})();
