'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import ArrowRightIcon from '@/components/icons/arrow-right-icon';
import CloseIcon from '@/components/icons/close-icon';
import BubbleTail, { tailAt } from '@/components/ui/bubble-tail';
import PillText from '@/components/ui/pill-text';

const KEY = 'size-tip';
const TIMES = 2;
const DAY = 864e5;
const WAIT = 1500;
const GAP = 18;
const WIDTH = 320;
const EDGE = 12;

function takeTurn(): boolean {
  try {
    const [times, last] = JSON.parse(localStorage.getItem(KEY) ?? '[0,0]') as [number, number];
    if (times >= TIMES || Date.now() - last < DAY) return false;
    localStorage.setItem(KEY, JSON.stringify([times + 1, Date.now()]));
    return true;
  } catch {
    return false;
  }
}

function placeUnder(button: HTMLElement) {
  const screen = document.documentElement.clientWidth;
  const { left: from, right: to, width: wide } = button.getBoundingClientRect();
  if (from < EDGE || to > screen - EDGE)
    button.closest('[data-sticky-bar]')?.scrollBy({ left: from + wide / 2 - screen / 2, behavior: 'instant' });
  const r = button.getBoundingClientRect();
  const width = Math.min(WIDTH, screen - 2 * EDGE);
  const left = Math.max(EDGE, Math.min(r.left, screen - width - EDGE));
  return {
    x: Math.round(left + window.scrollX),
    y: Math.round(r.bottom + window.scrollY + GAP),
    tail: tailAt(r.left - left + r.width / 2, width),
  };
}

/**
 * A tip under a listing's Size filter: tell us what fits you, and we'll suggest
 * sizes. It comes up by itself a moment after the page opens, twice at most and
 * not on the same day. Escape or a click anywhere closes it.
 */
export default function SizeTip({ filter }: { filter: string }) {
  const [place, setPlace] = useState<ReturnType<typeof placeUnder> | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const open = place !== null;
  const close = () => setPlace(null);

  useEffect(() => {
    const button = () => document.querySelector<HTMLElement>(`[data-filter="${filter}"]`);
    const timer = window.setTimeout(() => {
      const el = button();
      if (!el || document.querySelector('.filter-pop, .drawer, .dialog') || !takeTurn()) return;
      setPlace(placeUnder(el));
    }, WAIT);
    const follow = () => {
      const el = button();
      setPlace((now) => (now && el ? placeUnder(el) : now));
    };
    window.addEventListener('resize', follow);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', follow);
    };
  }, [filter]);

  useEffect(() => {
    if (!open) return;
    ref.current?.focus({ preventScroll: true });
    const away = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setPlace(null);
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setPlace(null);
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', key);
    };
  }, [open]);

  if (!place) return null;
  return createPortal(
    <div
      ref={ref}
      tabIndex={-1}
      className="size-tip pop"
      role="dialog"
      aria-labelledby="size-tip-title"
      style={{ translate: `${place.x}px ${place.y}px` }}
    >
      <BubbleTail x={place.tail} />
      <button className="size-tip__close" type="button" aria-label="Close" onClick={close}>
        <CloseIcon />
      </button>
      <h2 id="size-tip-title">Your size, without guessing</h2>
      <p>Add a few things that fit you well, and we’ll suggest the right size as you shop.</p>
      <a className="pill" href="/your-sizes/">
        <PillText>Add items</PillText>
        <span className="pill__arrow">
          <ArrowRightIcon />
        </span>
      </a>
    </div>,
    document.body,
  );
}
