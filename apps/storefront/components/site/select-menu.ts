import { SHAPES } from '@/components/icons/shapes';

const TICK = `<svg class="icon icon--s" viewBox="2 2 20 20" aria-hidden="true"><path d="${SHAPES.tick[0].d}"/></svg>`;
const GAP = 0;

const usable = (t: EventTarget | null): HTMLSelectElement | null => {
  const s = t instanceof Element ? t.closest('select') : null;
  return s && !s.multiple && s.size <= 1 && !s.disabled ? s : null;
};

const isWithin = (box: Node | null, t: EventTarget | null) => !!box && t instanceof Node && box.contains(t);

const opensMenu = (e: KeyboardEvent) =>
  e.key === 'Enter' || e.key === ' ' || (e.altKey && e.key === 'ArrowDown') || e.key === 'F4';

function movedTo(key: string, active: number, count: number): number | null {
  switch (key) {
    case 'ArrowDown':
      return active + 1;
    case 'ArrowUp':
      return active - 1;
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return null;
  }
}

function place(menu: HTMLElement, owner: HTMLElement) {
  const r = owner.getBoundingClientRect();
  menu.style.width = `${r.width}px`;
  menu.style.left = `${r.left}px`;
  const below = window.innerHeight - r.bottom - GAP - 8;
  const above = r.top - GAP - 8;
  const h = Math.min(menu.scrollHeight, 480);
  if (h <= below || below >= above) {
    menu.style.top = `${r.bottom + GAP}px`;
    menu.style.maxHeight = `${Math.min(480, below)}px`;
  } else {
    menu.style.top = `${Math.max(8, r.top - GAP - Math.min(h, above))}px`;
    menu.style.maxHeight = `${Math.min(480, above)}px`;
  }
}

function drawOption(o: HTMLOptionElement, i: number, chosen: boolean) {
  const li = document.createElement('li');
  li.id = `select-menu-option-${i}`;
  li.setAttribute('role', 'option');
  li.setAttribute('aria-selected', String(chosen));
  if (o.disabled) li.setAttribute('aria-disabled', 'true');
  li.innerHTML = `<span></span>${chosen ? TICK : ''}`;
  li.firstElementChild!.textContent = o.text;
  return li;
}

function drawMenu(s: HTMLSelectElement) {
  const menu = document.createElement('ul');
  menu.className = 'select-menu';
  menu.setAttribute('role', 'listbox');
  menu.tabIndex = -1;
  const label = s.getAttribute('aria-label');
  if (label) menu.setAttribute('aria-label', label);
  return menu;
}

export class SelectMenu {
  private menu: HTMLUListElement | null = null;
  private owner: HTMLSelectElement | null = null;
  private active = -1;

  listen() {
    document.addEventListener('mousedown', this.onDown, true);
    document.addEventListener('keydown', this.onKey, true);
  }

  stop() {
    this.close(false);
    document.removeEventListener('mousedown', this.onDown, true);
    document.removeEventListener('keydown', this.onKey, true);
  }

  private open(s: HTMLSelectElement) {
    this.close(false);
    const menu = drawMenu(s);
    this.owner = s;
    this.menu = menu;
    for (const [i, o] of [...s.options].entries()) {
      const li = drawOption(o, i, i === s.selectedIndex);
      li.addEventListener('mousemove', () => {
        if (this.active !== i) this.highlight(i);
      });
      li.addEventListener('click', () => {
        if (!o.disabled) this.choose(i);
      });
      menu.appendChild(li);
    }
    document.body.appendChild(menu);
    s.setAttribute('aria-expanded', 'true');
    place(menu, s);
    this.highlight(Math.max(0, s.selectedIndex));
    menu.focus({ preventScroll: true });
    menu.addEventListener('keydown', this.onMenuKey);
    window.addEventListener('resize', this.onScroll);
    window.addEventListener('scroll', this.onScroll, true);
  }

  private close(focus = true) {
    if (!this.menu) return;
    this.menu.remove();
    this.menu = null;
    this.owner?.setAttribute('aria-expanded', 'false');
    if (focus) this.owner?.focus();
    this.owner = null;
    window.removeEventListener('resize', this.onScroll);
    window.removeEventListener('scroll', this.onScroll, true);
  }

  private highlight(i: number) {
    if (!this.menu) return;
    const items = [...this.menu.children] as HTMLElement[];
    if (!items.length) return;
    this.active = Math.max(0, Math.min(items.length - 1, i));
    for (const [n, li] of items.entries()) li.toggleAttribute('data-active', n === this.active);
    const active = items[this.active]!;
    this.menu.setAttribute('aria-activedescendant', active.id);
    active.scrollIntoView({ block: 'nearest' });
  }

  private choose(i: number) {
    const s = this.owner;
    if (!s) return;
    const opt = s.options[i];
    this.close();
    if (opt && !opt.disabled && s.selectedIndex !== i) {
      s.selectedIndex = i;
      s.dispatchEvent(new Event('input', { bubbles: true }));
      s.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  private onScroll = (e: Event) => {
    if (!isWithin(this.menu, e.target)) this.close(false);
  };

  private onMenuKey = (e: KeyboardEvent) => {
    if (!this.menu) return;
    if (e.key === 'Tab') {
      this.close(false);
      return;
    }
    const to = movedTo(e.key, this.active, this.menu.children.length);
    if (to !== null) this.highlight(to);
    else if (e.key === 'Enter' || e.key === ' ') this.choose(this.active);
    else if (e.key === 'Escape') this.close();
    else return;
    e.preventDefault();
  };

  private onDown = (e: MouseEvent) => {
    if (isWithin(this.menu, e.target)) return;
    const s = usable(e.target);
    if (!s || e.button !== 0) {
      this.close(false);
      return;
    }
    e.preventDefault();
    if (this.owner === s) {
      this.close();
      return;
    }
    s.focus({ preventScroll: true });
    this.open(s);
  };

  private onKey = (e: KeyboardEvent) => {
    if (this.menu) return;
    const s = usable(e.target);
    if (!s || !opensMenu(e)) return;
    e.preventDefault();
    this.open(s);
  };
}
