'use client';

import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import BubbleTail, { tailAt } from '@/components/ui/bubble-tail';
import { Body } from '@/components/ui/listing-filters/body';
import { cleared, hasChoice, same } from '@/components/ui/listing-filters/state';
import type { FilterButton, Selection } from '@/lib/utils/filter-query';

const POP_WIDTH = 312;
const POP_MAX = 480;
const POP_MIN = 280;
const GAP = 18;
const MARGIN = 8;

function placeUnder(r: DOMRect, bar: Element | null) {
  const x = Math.round(
    r.left + POP_WIDTH <= document.documentElement.clientWidth ? r.left : Math.max(MARGIN, r.right - POP_WIDTH),
  );
  const y = Math.round(r.bottom + GAP);
  const tail = tailAt(r.left - x + r.width / 2, POP_WIDTH);
  return bar && bar.getBoundingClientRect().top <= 0
    ? { position: 'fixed' as const, x, y, tail }
    : { position: 'absolute' as const, x: x + Math.round(window.scrollX), y: y + Math.round(window.scrollY), tail };
}

function useFittingHeight(ref: RefObject<HTMLElement | null>, brand: boolean | undefined) {
  const [maxHeight, setMaxHeight] = useState(POP_MAX);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const most = Math.min(POP_MAX, Math.max(POP_MIN, window.innerHeight - el.getBoundingClientRect().top - MARGIN));
    if (brand) return setMaxHeight(most);
    const prev = [el.style.height, el.style.maxHeight, el.style.minHeight] as const;
    el.style.height = 'auto';
    el.style.maxHeight = 'none';
    el.style.minHeight = '0';
    const natural = el.offsetHeight;
    [el.style.height, el.style.maxHeight, el.style.minHeight] = prev;
    setMaxHeight(Math.min(most, Math.ceil(natural)));
  }, [ref, brand]);

  return maxHeight;
}

function usePlace(anchor: DOMRect, el: HTMLElement | undefined) {
  const [at, setAt] = useState(() => placeUnder(anchor, el?.closest('[data-sticky-bar]') ?? null));
  useEffect(() => {
    const bar = el?.closest('[data-sticky-bar]');
    if (!el || !bar) return;
    const follow = () => setAt(placeUnder(el.getBoundingClientRect(), bar));
    window.addEventListener('scroll', follow, { passive: true });
    window.addEventListener('resize', follow);
    return () => {
      window.removeEventListener('scroll', follow);
      window.removeEventListener('resize', follow);
    };
  }, [el]);

  return at;
}

function useTakeFocus(ref: RefObject<HTMLElement | null>, el: HTMLElement | undefined) {
  useEffect(() => {
    const pop = ref.current;
    pop?.focus({ preventScroll: true });
    return () => {
      if (!document.activeElement || document.activeElement === document.body || pop?.contains(document.activeElement))
        el?.focus({ preventScroll: true });
    };
  }, [ref, el]);
}

function useCloseAway(ref: RefObject<HTMLElement | null>, onClose: () => void) {
  useEffect(() => {
    const away = (e: MouseEvent) => {
      const t = e.target as Node;
      if (ref.current?.contains(t)) return;
      if ((t as Element).closest?.('[aria-haspopup]')) return;
      onClose();
    };
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', key);
    };
  }, [ref, onClose]);
}

function Foot({
  name,
  canReset,
  canSave,
  onReset,
  onSave,
}: {
  name: string;
  canReset: boolean;
  canSave: boolean;
  onReset: () => void;
  onSave: () => void;
}) {
  return (
    <div className="filter-pop__foot">
      <button
        className="pill pill--plain pill--quiet"
        type="button"
        disabled={!canReset}
        aria-label={`reset the ${name} filter`}
        onClick={onReset}
      >
        Reset
      </button>
      <button
        className="pill pill--plain"
        type="button"
        disabled={!canSave}
        aria-label={`Save the ${name} filter`}
        onClick={onSave}
      >
        Save
      </button>
    </div>
  );
}

export function Popover({
  id,
  button,
  anchor,
  el,
  draft,
  applied,
  onDraft,
  onSave,
  onClose,
}: {
  id: string;
  button: FilterButton | null;
  anchor: DOMRect;
  el?: HTMLElement;
  draft: Selection;
  applied: Selection;
  onDraft: (s: Selection) => void;
  onSave: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const name = button ? button.label : 'Sort by';
  const sort = !button;
  const brand = button?.facets.some((f) => f.key === 'brands');
  const price = button?.facets.some((f) => f.type === 'range');

  const maxHeight = useFittingHeight(ref, brand);
  const at = usePlace(anchor, el);
  useTakeFocus(ref, el);
  useCloseAway(ref, onClose);

  const body = <Body button={button} sel={draft} onChange={onDraft} />;
  return createPortal(
    <div
      ref={ref}
      tabIndex={-1}
      className="filter-pop pop"
      aria-label={sort ? 'Sort by' : `filter by ${name}`}
      id={id}
      role="dialog"
      aria-modal="false"
      style={{
        position: at.position,
        zIndex: sort ? 100001 : 82,
        transform: `translate(${at.x}px, ${at.y}px)`,
        maxHeight,
        height: brand ? POP_MAX : undefined,
        width: POP_WIDTH,
      }}
    >
      <BubbleTail x={at.tail} />
      {brand ? body : <div className={`filter-pop__scroll${price ? ' filter-pop__scroll--roomy' : ''}`}>{body}</div>}
      <Foot
        name={name}
        canReset={hasChoice(draft, button)}
        canSave={!same(draft, applied)}
        onReset={() => onDraft(cleared(draft, button))}
        onSave={onSave}
      />
    </div>,
    document.body,
  );
}
