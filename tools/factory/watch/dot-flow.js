/* The dock's activity light (T0-155): a 7 by 7 grid of dots playing a short animation, beside a word for what the
   factory is doing. Each item plays its frames a few times, then the word slides down and out, the next slides in
   from above, and the box eases to the new word's width. Written for this page; styled by the .df rules in style.css.

   DotFlow.mount() -> { el, setItems(items), destroy() }
     items: [{ title, frames, duration = 160, repeat = 1, tone }], frames being lists of lit dot indexes (row by row,
     0 to 48) and tone 'ask' lighting the dots orange.
   DotFlow.patterns: the frame sets the page uses, built here from geometry. */
window.DotFlow = (() => {
  const N = 7;
  const MID = 3;
  const at = (r, c) => r * N + c;
  const cells = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) cells.push([r, c]);
  const where = (test) => cells.filter(([r, c]) => test(r, c)).map(([r, c]) => at(r, c));
  const ring = (k) => where((r, c) => Math.max(Math.abs(r - MID), Math.abs(c - MID)) === k);
  const there = (frames) => [...frames, ...frames.slice(1, -1).reverse()];

  const patterns = {
    // resting: a square ring breathing out from the centre and back
    breathe: there([0, 1, 2, 3].map(ring)),
    // planning: a 2 by 2 block circling the grid, looking around
    orbit: [[1, 1], [1, 3], [1, 4], [3, 4], [4, 4], [4, 3], [4, 1], [3, 1]].map(([r, c]) => where((y, x) => y >= r && y < r + 2 && x >= c && x < c + 2)),
    // implementing: a diagonal band sweeping from the top left corner to the bottom right
    sweep: Array.from({ length: 2 * N }, (_, k) => where((r, c) => r + c === k || r + c === k - 1)),
    // verifying and testing: rows filling from the bottom, then clearing
    fill: [...Array.from({ length: N + 1 }, (_, k) => where((r) => r >= N - k)), []],
    // reviewing and auditing: a column reading across and back
    scan: there(Array.from({ length: N }, (_, k) => where((r, c) => c === k))),
    // publishing and merging: an arrow climbing out of the top
    rise: Array.from({ length: N + 3 }, (_, k) => {
      const tip = N - 1 - k + 2;
      return where((r, c) => (c === MID && r >= tip && r <= tip + 3) || (r === tip + 1 && Math.abs(c - MID) === 1) || (r === tip + 2 && Math.abs(c - MID) === 2));
    }),
    // waiting for the founder: a beat from the centre, twice, then a rest
    pulse: [[], ring(0), [...ring(0), ...ring(1)], [...ring(1), ...ring(2)], ring(2), [], ring(0), [...ring(0), ...ring(1)], ring(1), [], [], []],
  };

  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  function mount() {
    const root = document.createElement('div');
    root.className = 'df';
    const grid = document.createElement('span');
    grid.className = 'df-grid';
    grid.setAttribute('aria-hidden', 'true');
    const dots = Array.from({ length: N * N }, () => grid.appendChild(document.createElement('i')));
    const box = document.createElement('span');
    box.className = 'df-box';
    const word = document.createElement('span');
    word.className = 'df-word';
    box.append(word);
    root.append(grid, box);

    let items = [];
    let item = 0;
    let frame = 0;
    let played = 0;
    let timer = 0;

    function light(lit, tone) {
      const on = new Set(lit);
      dots.forEach((d, i) => d.classList.toggle('is-on', on.has(i)));
      grid.classList.toggle('is-ask', tone === 'ask');
    }
    // the box eases from its width now to the new word's; before the light is on the page it simply fits its word
    function fitBox() {
      requestAnimationFrame(() => {
        const w = word.offsetWidth;
        box.style.width = w ? `${w + 1}px` : '';
      });
    }
    // the word leaves downward with a blur and the next arrives from above
    async function swapWord(title) {
      if (word.textContent === title) return;
      if (reduced() || !word.textContent) {
        word.textContent = title;
        fitBox();
        return;
      }
      box.style.width = `${box.offsetWidth}px`;
      await word.animate([{ transform: 'translateY(0)', opacity: 1, filter: 'blur(0)' }, { transform: 'translateY(16px)', opacity: 0, filter: 'blur(6px)' }], { duration: 420, easing: 'cubic-bezier(0.55, 0, 1, 0.45)', fill: 'forwards' }).finished;
      word.textContent = title;
      fitBox();
      word.animate([{ transform: 'translateY(-16px)', opacity: 0, filter: 'blur(4px)' }, { transform: 'translateY(0)', opacity: 1, filter: 'blur(0)' }], { duration: 600, easing: 'cubic-bezier(0, 0.55, 0.45, 1)', fill: 'forwards' });
    }
    function tick() {
      const it = items[item];
      if (!it) return;
      light(it.frames[frame] ?? [], it.tone);
      frame += 1;
      if (frame >= it.frames.length) {
        frame = 0;
        played += 1;
        if (played >= (it.repeat ?? 1)) {
          played = 0;
          item = (item + 1) % items.length;
          swapWord(items[item].title);
        }
      }
      timer = setTimeout(tick, items[item].duration ?? 160);
    }

    return {
      el: root,
      setItems(next) {
        const same = JSON.stringify(next.map((i) => [i.title, i.tone])) === JSON.stringify(items.map((i) => [i.title, i.tone]));
        items = next;
        root.setAttribute('aria-label', next.map((i) => i.title).join(', '));
        if (same) return;
        clearTimeout(timer);
        item = 0;
        frame = 0;
        played = 0;
        swapWord(items[0]?.title ?? '');
        if (reduced()) {
          // a still picture: the first item's fullest frame
          const f = items[0]?.frames ?? [];
          light(f.reduce((a, b) => (b.length > a.length ? b : a), []), items[0]?.tone);
          return;
        }
        tick();
      },
      destroy() {
        clearTimeout(timer);
        root.remove();
      },
    };
  }

  return { mount, patterns };
})();
