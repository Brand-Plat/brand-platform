/* One group of an agent's tool calls in the Live activity feed (T0-155): a header that says what the agent did
   ("Explored 3 files and 2 searches", how long, how many tokens) over the list of its calls. Written for this page.

   ToolGroup.mount(host, props) -> { update(props), destroy() }. Props:
     state            'completed' | 'pending' | 'interrupted'
     nestedTools      [{ category: 'file' | 'search' | 'command' | 'generic', title, subtitle, isError }]
     completeLabel    the header word once done ("Explored"); shimmerLabel while pending ("Exploring")
     interruptedLabel the one line an interrupted group shows
     description      the header's text when there are no tools
     elapsedTime      text at the right of the header
     maxVisibleTools  rows a pending group shows before it scrolls (5)
     defaultOpen      whether the list starts open

   A pending group is the run's newest: its header shimmers, its calls appear one at a time the first time it is shown,
   the newest call shimmers, and once the list is taller than maxVisibleTools rows it keeps to its bottom under a fade.
   Opening and closing is the reader's and survives updates. */
window.ToolGroup = (() => {
  const ROW = 28; // px, one call's row; .tg-tool in style.css
  const STAGGER = 450; // ms between calls appearing in a newly shown pending group
  const FADE_FROM = 5; // a streaming list fades at the top once it shows this many calls

  // 24 x 24 outline glyphs, stroked with currentColor
  const GLYPH = {
    file: ['M7 3h7l5 5v13H7z', 'M14 3v5h5'],
    search: ['M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13', 'M15.5 15.5L20 20'],
    command: ['M5 7l5 5l-5 5', 'M12 18h7'],
  };
  GLYPH.generic = GLYPH.file;

  const NS = 'http://www.w3.org/2000/svg';
  function glyph(category, cls) {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', cls);
    svg.setAttribute('aria-hidden', 'true');
    for (const d of GLYPH[category] ?? GLYPH.generic) {
      const path = document.createElementNS(NS, 'path');
      path.setAttribute('d', d);
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', 'currentColor');
      path.setAttribute('stroke-width', '1.8');
      path.setAttribute('stroke-linecap', 'round');
      path.setAttribute('stroke-linejoin', 'round');
      svg.append(path);
    }
    return svg;
  }

  function node(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  function list(parts) {
    if (parts.length < 2) return parts[0] ?? '';
    return `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
  }
  /** "3 files, 2 searches and 1 command"; while pending only files and searches, since commands are still running. */
  function summary(tools, pending) {
    const count = (c) => tools.filter((t) => t.category === c).length;
    const parts = [];
    if (count('file')) parts.push(plural(count('file'), 'file'));
    if (count('search')) parts.push(plural(count('search'), 'search', 'searches'));
    if (!pending && count('command')) parts.push(plural(count('command'), 'command'));
    return list(parts);
  }

  function mount(host, initial) {
    let props = { ...initial };
    let open = props.defaultOpen ?? (props.state === 'pending' && (props.nestedTools?.length ?? 0) > 0);
    // calls shown so far: a pending group reveals them one at a time, the first time only
    let shown = props.state === 'pending' ? 0 : (props.nestedTools?.length ?? 0);
    let timer = 0;
    const root = node('div', 'tg');
    host.append(root);

    function reveal() {
      clearTimeout(timer);
      if (props.state !== 'pending' || shown >= (props.nestedTools?.length ?? 0)) return;
      timer = setTimeout(() => {
        shown += 1;
        render();
        reveal();
      }, shown === 0 ? 0 : STAGGER);
    }

    function render() {
      const tools = props.nestedTools ?? [];
      const pending = props.state === 'pending';
      if (props.state === 'interrupted') {
        root.replaceChildren(node('div', 'tg-interrupted', props.interruptedLabel ?? ''));
        return;
      }
      const visible = pending ? tools.slice(0, shown) : tools;
      const hasTools = tools.length > 0;

      const head = node('button', `tg-head${hasTools ? '' : ' is-static'}`);
      head.type = 'button';
      if (hasTools) {
        head.setAttribute('aria-expanded', String(open));
        head.addEventListener('click', () => {
          open = !open;
          render();
        });
        const chevron = node('span', `tg-chevron icon${open ? ' is-open' : ''}`);
        chevron.style.setProperty('--icon', 'url("/icons/chevron-right.svg")');
        chevron.setAttribute('aria-hidden', 'true');
        head.append(chevron);
      } else head.disabled = true;
      head.append(node('span', `tg-label${pending ? ' tg-shimmer' : ''}`, pending ? (props.shimmerLabel ?? props.completeLabel) : props.completeLabel));
      const sub = hasTools ? summary(visible, pending) : (props.description ?? '');
      if (sub) head.append(node('span', 'tg-sub', sub));
      if (props.elapsedTime) head.append(node('span', 'tg-elapsed', props.elapsedTime));

      const parts = [head];
      let listEl = null;
      if (hasTools && open) {
        const body = node('div', 'tg-body');
        const streaming = pending && visible.length >= FADE_FROM;
        if (streaming) body.append(node('div', 'tg-fade'));
        listEl = node('div', `tg-list${tools.length > 1 ? ' is-spaced' : ''}${streaming ? ' is-streaming' : ''}`);
        if (streaming) listEl.style.height = `${Math.max(1, props.maxVisibleTools ?? 5) * ROW}px`;
        visible.forEach((t, i) => {
          const row = node('div', 'tg-tool');
          row.append(glyph(t.category, `tg-tool__icon${t.isError ? ' is-error' : ''}`));
          const newest = pending && i === visible.length - 1;
          row.append(node('span', `tg-tool__title${newest ? ' tg-shimmer' : ''}${t.isError ? ' is-error' : ''}`, t.title));
          if (t.subtitle) {
            const s = node('span', 'tg-tool__sub', t.subtitle);
            s.title = t.subtitle;
            row.append(s);
          }
          listEl.append(row);
        });
        body.append(listEl);
        parts.push(body);
      }
      root.replaceChildren(...parts);
      if (listEl && pending) listEl.scrollTop = listEl.scrollHeight;
    }

    render();
    reveal();
    return {
      update(next) {
        const was = props.state;
        props = { ...props, ...next };
        // a finished group shows every call; a group that is still pending keeps streaming from where it is
        if (props.state !== 'pending') shown = props.nestedTools?.length ?? 0;
        else if (was !== 'pending') shown = Math.min(shown, props.nestedTools?.length ?? 0);
        render();
        reveal();
      },
      destroy() {
        clearTimeout(timer);
        root.remove();
      },
    };
  }

  return { mount, summary };
})();
