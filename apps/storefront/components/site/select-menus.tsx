'use client';
import '@/styles/select-menu.css';

import { useEffect } from 'react';
import { SHAPES } from '@/components/icons/shapes';

const TICK = `<svg class="icon icon--s" viewBox="2 2 20 20" aria-hidden="true"><path d="${SHAPES.tick[0].d}"/></svg>`;
const GAP = 0;

export default function SelectMenus() {
  useEffect(() => {
    let menu: HTMLUListElement | null = null;
    let owner: HTMLSelectElement | null = null;
    let active = -1;

    const usable = (t: EventTarget | null): HTMLSelectElement | null => {
      const s = t instanceof Element ? t.closest('select') : null;
      return s && !s.multiple && s.size <= 1 && !s.disabled ? s : null;
    };

    const highlight = (i: number) => {
      if (!menu) return;
      const items = [...menu.children] as HTMLElement[];
      if (!items.length) return;
      active = Math.max(0, Math.min(items.length - 1, i));
      items.forEach((li, n) => li.toggleAttribute('data-active', n === active));
      menu.setAttribute('aria-activedescendant', items[active]!.id);
      items[active]!.scrollIntoView({ block: 'nearest' });
    };

    const place = () => {
      if (!menu || !owner) return;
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
    };

    const close = (focus = true) => {
      if (!menu) return;
      menu.remove();
      menu = null;
      owner?.setAttribute('aria-expanded', 'false');
      if (focus) owner?.focus();
      owner = null;
      window.removeEventListener('resize', onScroll);
      window.removeEventListener('scroll', onScroll, true);
    };

    const choose = (i: number) => {
      const s = owner;
      if (!s) return;
      const opt = s.options[i];
      close();
      if (opt && !opt.disabled && s.selectedIndex !== i) {
        s.selectedIndex = i;
        s.dispatchEvent(new Event('input', { bubbles: true }));
        s.dispatchEvent(new Event('change', { bubbles: true }));
      }
    };

    const onScroll = (e: Event) => {
      if (menu && e.target instanceof Node && menu.contains(e.target)) return;
      close(false);
    };

    const open = (s: HTMLSelectElement) => {
      close(false);
      owner = s;
      menu = document.createElement('ul');
      menu.className = 'select-menu';
      menu.setAttribute('role', 'listbox');
      menu.tabIndex = -1;
      const label = s.getAttribute('aria-label');
      if (label) menu.setAttribute('aria-label', label);
      [...s.options].forEach((o, i) => {
        const li = document.createElement('li');
        li.id = `select-menu-option-${i}`;
        li.setAttribute('role', 'option');
        li.setAttribute('aria-selected', String(i === s.selectedIndex));
        if (o.disabled) li.setAttribute('aria-disabled', 'true');
        li.innerHTML = `<span></span>${i === s.selectedIndex ? TICK : ''}`;
        li.firstElementChild!.textContent = o.text;
        li.addEventListener('mousemove', () => active !== i && highlight(i));
        li.addEventListener('click', () => !o.disabled && choose(i));
        menu!.appendChild(li);
      });
      document.body.appendChild(menu);
      s.setAttribute('aria-expanded', 'true');
      place();
      highlight(Math.max(0, s.selectedIndex));
      menu.focus({ preventScroll: true });
      menu.addEventListener('keydown', onMenuKey);
      window.addEventListener('resize', onScroll);
      window.addEventListener('scroll', onScroll, true);
    };

    const onMenuKey = (e: KeyboardEvent) => {
      if (!menu) return;
      const n = menu.children.length;
      if (e.key === 'ArrowDown') highlight(active + 1);
      else if (e.key === 'ArrowUp') highlight(active - 1);
      else if (e.key === 'Home') highlight(0);
      else if (e.key === 'End') highlight(n - 1);
      else if (e.key === 'Enter' || e.key === ' ') choose(active);
      else if (e.key === 'Escape') close();
      else if (e.key === 'Tab') return close(false);
      else return;
      e.preventDefault();
    };

    const onDown = (e: MouseEvent) => {
      if (menu && e.target instanceof Node && menu.contains(e.target)) return;
      const s = usable(e.target);
      if (s && e.button === 0) {
        e.preventDefault();
        if (owner === s) close();
        else {
          s.focus({ preventScroll: true });
          open(s);
        }
        return;
      }
      close(false);
    };

    const onKey = (e: KeyboardEvent) => {
      if (menu) return;
      const s = usable(e.target);
      if (!s) return;
      if (e.key === 'Enter' || e.key === ' ' || (e.altKey && e.key === 'ArrowDown') || e.key === 'F4') {
        e.preventDefault();
        open(s);
      }
    };

    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('keydown', onKey, true);
    return () => {
      close(false);
      document.removeEventListener('mousedown', onDown, true);
      document.removeEventListener('keydown', onKey, true);
    };
  }, []);

  return null;
}
