/* The Runs view's graph (T0-155): cards on a dotted canvas joined by curved arrows, which the reader pans, zooms and
   rearranges. Written for this page.

   Flow.mount(host, { label, fitViewPadding, onNodeDragEnd }) -> { overlay, setNodes, setEdges, fit, destroy }
     node: { id, position: { x, y }, content: Node, contentKey, className, off, selected, title }
           content is replaced only when contentKey changes; off dims the card; selected rings it
     edge: { from, to, arrow, dashed, animated, color: 'primary' | 'info' | 'warning' | 'danger', width, label, title }
     overlay: a layer over the canvas, fixed to its corners, for the page's own panels
     onNodeDragEnd(id, { x, y }) is called when the reader drops a card somewhere new

   Gestures: drag the canvas to pan, the wheel with Control (or a trackpad pinch) to zoom at the pointer, the wheel alone
   to pan, drag a card to move it. Keys, with the canvas or a card focused: arrows pan (or move the focused card), + and
   - zoom, 0 fits everything. The lock button stops all of it. Reduced motion stops the marching edges. */
window.Flow = (() => {
  const NS = 'http://www.w3.org/2000/svg';
  const MIN_ZOOM = 0.2;
  const MAX_ZOOM = 2;
  const GRID = 22; // px between background dots at zoom 1
  const ARROW = 9; // arrowhead length
  const KEY_STEP = 40; // px a key press pans or moves

  let uid = 0;
  const svgEl = (tag, attrs = {}) => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
    return n;
  };
  const div = (cls) => {
    const n = document.createElement('div');
    n.className = cls;
    return n;
  };
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  // control-button glyphs, 24 x 24, stroked
  const CONTROL_GLYPH = {
    in: 'M12 6v12M6 12h12',
    out: 'M6 12h12',
    fit: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
    lock: 'M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6z',
    unlock: 'M7 11V8a5 5 0 0 1 9.6-2M6 11h12v9H6z',
  };
  function controlGlyph(name) {
    const s = svgEl('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' });
    s.append(svgEl('path', { d: CONTROL_GLYPH[name], fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
    return s;
  }

  /* Edge geometry. An edge leaves the side of its card that faces the other card and arrives square-on at the facing
     side of the target, as a cubic curve whose handles reach out along each side's normal. */
  const NORMAL = { left: [-1, 0], right: [1, 0], top: [0, -1], bottom: [0, 1] };
  function facingSides(a, b) {
    const dx = b.x + b.w / 2 - (a.x + a.w / 2);
    const dy = b.y + b.h / 2 - (a.y + a.h / 2);
    // compare in units of the cards' own size, so wide cards prefer to connect sideways only when truly side by side
    const horizontal = Math.abs(dx) / ((a.w + b.w) / 2) > Math.abs(dy) / ((a.h + b.h) / 2);
    if (horizontal) return dx > 0 ? ['right', 'left'] : ['left', 'right'];
    return dy > 0 ? ['bottom', 'top'] : ['top', 'bottom'];
  }
  function sidePoint(r, side) {
    if (side === 'left') return { x: r.x, y: r.y + r.h / 2 };
    if (side === 'right') return { x: r.x + r.w, y: r.y + r.h / 2 };
    if (side === 'top') return { x: r.x + r.w / 2, y: r.y };
    return { x: r.x + r.w / 2, y: r.y + r.h };
  }
  function route(a, b) {
    const [sa, sb] = facingSides(a, b);
    const p0 = sidePoint(a, sa);
    const tip = sidePoint(b, sb);
    const reach = clamp(Math.hypot(tip.x - p0.x, tip.y - p0.y) * 0.45, 36, 220);
    const [nax, nay] = NORMAL[sa];
    const [nbx, nby] = NORMAL[sb];
    const c1 = { x: p0.x + nax * reach, y: p0.y + nay * reach };
    const c2 = { x: tip.x + nbx * reach, y: tip.y + nby * reach };
    return { p0, c1, c2, tip, into: [-nbx, -nby] };
  }
  function bezierAt({ p0, c1, c2, tip }, t) {
    const u = 1 - t;
    const k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
    return { x: k[0] * p0.x + k[1] * c1.x + k[2] * c2.x + k[3] * tip.x, y: k[0] * p0.y + k[1] * c1.y + k[2] * c2.y + k[3] * tip.y };
  }

  function mount(host, options = {}) {
    const id = `flow${(uid += 1)}`;
    const pad = options.fitViewPadding ?? 40;
    const view = { x: 0, y: 0, k: 1 };
    let locked = false;
    let fitted = false;
    let edges = [];
    const nodes = new Map(); // id -> { el, spec, x, y }

    const root = div('flow');
    root.tabIndex = 0;
    root.setAttribute('role', 'group');
    root.setAttribute('aria-roledescription', 'canvas');
    if (options.label) root.setAttribute('aria-label', options.label);

    const underlay = div('flow__underlay');
    const bg = svgEl('svg', { class: 'flow__bg', 'aria-hidden': 'true' });
    const pattern = svgEl('pattern', { id: `${id}-dots`, patternUnits: 'userSpaceOnUse', width: GRID, height: GRID });
    pattern.append(svgEl('circle', { cx: 1, cy: 1, r: 1, fill: 'currentColor' }));
    const defs = svgEl('defs');
    defs.append(pattern);
    bg.append(defs, svgEl('rect', { width: '100%', height: '100%', fill: `url(#${id}-dots)` }));
    underlay.append(bg);

    const layer = div('flow__layer');
    const edgeSvg = svgEl('svg', { class: 'flow__edges', 'aria-hidden': 'true' });
    layer.append(edgeSvg);
    const overlay = div('flow__overlay');

    const controls = div('flow__controls');
    controls.setAttribute('role', 'group');
    controls.setAttribute('aria-label', 'Canvas controls');
    const button = (name, label, onClick) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'flow__control';
      b.setAttribute('aria-label', label);
      b.title = label;
      b.append(controlGlyph(name));
      b.addEventListener('click', onClick);
      controls.append(b);
      return b;
    };
    button('in', 'Zoom in', () => zoomAround(1.25));
    button('out', 'Zoom out', () => zoomAround(0.8));
    button('fit', 'Fit everything in view', () => fit());
    const lockButton = button('unlock', 'Lock the canvas', () => {
      locked = !locked;
      lockButton.setAttribute('aria-pressed', String(locked));
      lockButton.replaceChildren(controlGlyph(locked ? 'lock' : 'unlock'));
    });
    lockButton.setAttribute('aria-pressed', 'false');
    overlay.append(controls);

    root.append(underlay, layer, overlay);
    host.replaceChildren(root);

    function applyView() {
      layer.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.k})`;
      const step = GRID * view.k;
      pattern.setAttribute('width', step);
      pattern.setAttribute('height', step);
      pattern.setAttribute('x', ((view.x % step) + step) % step);
      pattern.setAttribute('y', ((view.y % step) + step) % step);
    }
    function zoomAround(factor, at) {
      if (locked) return;
      const r = root.getBoundingClientRect();
      const px = at ? at.x - r.left : r.width / 2;
      const py = at ? at.y - r.top : r.height / 2;
      const k = clamp(view.k * factor, MIN_ZOOM, MAX_ZOOM);
      // keep the graph point under the pointer where it is
      view.x = px - ((px - view.x) * k) / view.k;
      view.y = py - ((py - view.y) * k) / view.k;
      view.k = k;
      applyView();
    }

    const box = (n) => ({ x: n.x, y: n.y, w: n.el.offsetWidth, h: n.el.offsetHeight });
    function fit() {
      const list = [...nodes.values()];
      const w = root.clientWidth;
      const h = root.clientHeight;
      if (!list.length || !w || !h) return;
      const boxes = list.map(box);
      const x0 = Math.min(...boxes.map((b) => b.x));
      const y0 = Math.min(...boxes.map((b) => b.y));
      const x1 = Math.max(...boxes.map((b) => b.x + b.w));
      const y1 = Math.max(...boxes.map((b) => b.y + b.h));
      const k = clamp(Math.min((w - 2 * pad) / (x1 - x0 || 1), (h - 2 * pad) / (y1 - y0 || 1)), MIN_ZOOM, 1);
      view.k = k;
      view.x = (w - (x1 - x0) * k) / 2 - x0 * k;
      view.y = (h - (y1 - y0) * k) / 2 - y0 * k;
      applyView();
    }

    function place(n) {
      n.el.style.transform = `translate(${n.x}px, ${n.y}px)`;
    }

    function drawEdges() {
      edgeSvg.replaceChildren();
      for (const pill of layer.querySelectorAll('.flow__label')) pill.remove();
      for (const e of edges) {
        const a = nodes.get(e.from);
        const b = nodes.get(e.to);
        if (!a || !b) continue;
        const r = route(box(a), box(b));
        const width = e.width ?? 1.5;
        const head = e.arrow ? Math.max(ARROW, width * 3) : 0;
        // the line stops at the arrowhead's base, so its round cap does not poke through the point
        const end = { x: r.tip.x - r.into[0] * head * 0.8, y: r.tip.y - r.into[1] * head * 0.8 };
        const g = svgEl('g', { class: `flow__edge flow__edge--${e.color ?? 'muted'}${e.animated ? ' is-animated' : ''}` });
        if (e.title) {
          const t = svgEl('title');
          t.textContent = e.title;
          g.append(t);
        }
        const c2 = { x: r.c2.x - r.into[0] * head * 0.8, y: r.c2.y - r.into[1] * head * 0.8 };
        g.append(
          svgEl('path', {
            class: 'flow__line',
            d: `M${r.p0.x},${r.p0.y} C${r.c1.x},${r.c1.y} ${c2.x},${c2.y} ${end.x},${end.y}`,
            fill: 'none',
            stroke: 'currentColor',
            'stroke-width': width,
            'stroke-linecap': 'round',
            ...(e.dashed || e.animated ? { 'stroke-dasharray': '6 6' } : {}),
          }),
        );
        if (head) {
          // a filled triangle pointing along the edge's arrival direction
          const [dx, dy] = r.into;
          const bx = r.tip.x - dx * head;
          const by = r.tip.y - dy * head;
          const half = head * 0.55;
          g.append(svgEl('path', { d: `M${r.tip.x},${r.tip.y} L${bx - dy * half},${by + dx * half} L${bx + dy * half},${by - dx * half}Z`, fill: 'currentColor' }));
        }
        // a wider invisible stroke, so the edge's tooltip is easy to hover
        g.append(svgEl('path', { d: `M${r.p0.x},${r.p0.y} C${r.c1.x},${r.c1.y} ${r.c2.x},${r.c2.y} ${r.tip.x},${r.tip.y}`, fill: 'none', stroke: 'transparent', 'stroke-width': 12 }));
        edgeSvg.append(g);
        if (e.label) {
          const mid = bezierAt(r, 0.5);
          const pill = div(`flow__label flow__label--${e.color ?? 'muted'}`);
          pill.textContent = e.label;
          pill.style.left = `${mid.x}px`;
          pill.style.top = `${mid.y}px`;
          layer.append(pill);
        }
      }
    }
    let edgeFrame = 0;
    const redrawSoon = () => {
      if (!edgeFrame) edgeFrame = requestAnimationFrame(() => {
        edgeFrame = 0;
        drawEdges();
      });
    };

    function setNodes(list) {
      const keep = new Set(list.map((s) => s.id));
      for (const [key, n] of nodes) {
        if (keep.has(key)) continue;
        n.el.remove();
        nodes.delete(key);
      }
      for (const spec of list) {
        let n = nodes.get(spec.id);
        if (!n) {
          const el = div('flow__node');
          el.tabIndex = 0;
          el.dataset.id = spec.id;
          n = { el, spec: {}, x: spec.position.x, y: spec.position.y, moved: false };
          nodes.set(spec.id, n);
          layer.append(el);
        }
        if (n.spec.contentKey === undefined || n.spec.contentKey !== spec.contentKey) n.el.replaceChildren(spec.content);
        n.el.className = `flow__node${spec.className ? ` ${spec.className}` : ''}`;
        n.el.toggleAttribute('data-off', !!spec.off);
        n.el.setAttribute('aria-selected', String(!!spec.selected));
        if (spec.title) n.el.title = spec.title;
        else n.el.removeAttribute('title');
        // a position the reader did not set follows the page; one they dragged stays where they left it
        if (!n.moved) {
          n.x = spec.position.x;
          n.y = spec.position.y;
        }
        n.spec = spec;
        place(n);
      }
      if (!fitted && nodes.size && root.clientWidth) {
        fitted = true;
        fit();
      }
      redrawSoon();
    }
    function setEdges(list) {
      edges = list;
      redrawSoon();
    }

    // pointer: a press on a card drags it, anywhere else pans; the pointer is captured so a drag can leave the canvas
    let drag = null;
    root.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0 || locked || ev.target.closest('.flow__overlay > *')) return;
      const card = ev.target.closest('.flow__node');
      const n = card && nodes.get(card.dataset.id);
      drag = n ? { n, sx: ev.clientX, sy: ev.clientY, x: n.x, y: n.y, moved: false } : { sx: ev.clientX, sy: ev.clientY, x: view.x, y: view.y };
      root.setPointerCapture(ev.pointerId);
    });
    root.addEventListener('pointermove', (ev) => {
      if (!drag) return;
      const dx = ev.clientX - drag.sx;
      const dy = ev.clientY - drag.sy;
      if (drag.n) {
        if (!drag.moved && Math.hypot(dx, dy) < 3) return;
        drag.moved = true;
        drag.n.el.classList.add('is-dragging');
        drag.n.x = drag.x + dx / view.k;
        drag.n.y = drag.y + dy / view.k;
        place(drag.n);
        redrawSoon();
      } else {
        view.x = drag.x + dx;
        view.y = drag.y + dy;
        applyView();
      }
    });
    const endDrag = () => {
      if (drag?.n) {
        drag.n.el.classList.remove('is-dragging');
        if (drag.moved) {
          drag.n.moved = true;
          options.onNodeDragEnd?.(drag.n.spec.id, { x: Math.round(drag.n.x), y: Math.round(drag.n.y) });
        }
      }
      drag = null;
    };
    root.addEventListener('pointerup', endDrag);
    root.addEventListener('pointercancel', endDrag);

    root.addEventListener(
      'wheel',
      (ev) => {
        if (locked) return;
        ev.preventDefault();
        // a trackpad pinch arrives as a wheel event with ctrlKey set
        if (ev.ctrlKey || ev.metaKey) zoomAround(Math.exp(-ev.deltaY * 0.0025), { x: ev.clientX, y: ev.clientY });
        else {
          view.x -= ev.deltaX;
          view.y -= ev.deltaY;
          applyView();
        }
      },
      { passive: false },
    );

    root.addEventListener('keydown', (ev) => {
      if (locked || ev.altKey || ev.ctrlKey || ev.metaKey) return;
      const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      const card = document.activeElement?.closest?.('.flow__node');
      const n = card && nodes.get(card.dataset.id);
      if (arrows[ev.key]) {
        const [dx, dy] = arrows[ev.key];
        if (n) {
          n.x += (dx * KEY_STEP) / view.k;
          n.y += (dy * KEY_STEP) / view.k;
          n.moved = true;
          place(n);
          redrawSoon();
          options.onNodeDragEnd?.(n.spec.id, { x: Math.round(n.x), y: Math.round(n.y) });
        } else {
          view.x -= dx * KEY_STEP;
          view.y -= dy * KEY_STEP;
          applyView();
        }
      } else if (ev.key === '+' || ev.key === '=') zoomAround(1.25);
      else if (ev.key === '-') zoomAround(0.8);
      else if (ev.key === '0') fit();
      else return;
      ev.preventDefault();
    });

    // the first fit waits for the canvas to have a size; after that a resize keeps the view where it is
    const resize = new ResizeObserver(() => {
      if (!fitted && nodes.size && root.clientWidth) {
        fitted = true;
        fit();
      }
    });
    resize.observe(root);
    applyView();

    return {
      overlay,
      setNodes,
      setEdges,
      fit,
      destroy() {
        resize.disconnect();
        cancelAnimationFrame(edgeFrame);
        root.remove();
      },
    };
  }

  return { mount, route };
})();
