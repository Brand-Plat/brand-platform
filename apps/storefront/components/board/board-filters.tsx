'use client';

import { type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import SearchIcon from '@/components/icons/search-icon';
import { FilterButtonParts, filterButtonClass } from '@/components/listing/filter-button';
import BubbleTail, { tailAt } from '@/components/ui/bubble-tail';
import { PickRow } from '@/components/ui/listing-filters/rows';
import type { BoardCategory } from '@/lib/data/types';
import {
  type BoardSelection,
  CATEGORIES,
  NO_FILTER,
  RADIOS,
  setBoardSelection,
  useBoardSelection,
} from '@/lib/utils/board-filter';

type Name = keyof typeof RADIOS | 'Category' | 'Brands';
type Open = { name: Name; x: number; y: number; tail: number } | null;
const WIDTH = 340;

const isRadio = (n: Name): n is keyof typeof RADIOS => n in RADIOS;
const listOf = (s: BoardSelection, n: 'Category' | 'Brands') => (n === 'Category' ? s.category : s.brands) as string[];
const same = (a: BoardSelection, b: BoardSelection) => JSON.stringify(a) === JSON.stringify(b);

export default function BoardFilters({ filters, brands }: { filters: string[]; brands: string[] }) {
  const applied = useBoardSelection();
  const [open, setOpen] = useState<Open>(null);
  const [draft, setDraft] = useState<BoardSelection>(NO_FILTER);
  const close = useCallback(() => setOpen(null), []);

  useEffect(() => () => setBoardSelection(NO_FILTER), []);

  const toggle = (name: Name, button: HTMLElement) => {
    if (open?.name === name) return setOpen(null);
    const r = button.getBoundingClientRect();
    const x = Math.round(Math.min(r.left, document.documentElement.clientWidth - WIDTH - 12));
    setDraft(applied);
    setOpen({
      name,
      x: x + Math.round(window.scrollX),
      y: Math.round(r.bottom + window.scrollY + 16),
      tail: tailAt(r.left + r.width / 2 - x, WIDTH),
    });
  };

  return (
    <section className="filter-row" aria-label="Filter board">
      {filters.map((label) => {
        const name = label as Name;
        const count = isRadio(name) ? 0 : listOf(applied, name).length;
        const on = hasChoice(applied, name);
        const isOpen = open?.name === name;
        return (
          <button
            key={label}
            className={filterButtonClass(on)}
            type="button"
            aria-controls={label}
            aria-haspopup="dialog"
            aria-expanded={isOpen}
            aria-label={count ? `${label} ${count}` : label}
            onClick={(e) => toggle(name, e.currentTarget)}
          >
            <FilterButtonParts label={label} count={count} open={isOpen} />
          </button>
        );
      })}
      {open && (
        <Popup
          key={open.name}
          open={open}
          draft={draft}
          applied={applied}
          brands={brands}
          onDraft={setDraft}
          onClose={close}
          onSave={() => {
            setBoardSelection(draft);
            close();
          }}
        />
      )}
    </section>
  );
}

function useCloseAway(box: RefObject<HTMLElement | null>, name: Name, onClose: () => void) {
  useEffect(() => {
    const away = (e: MouseEvent) => {
      const t = e.target as Element;
      if (box.current?.contains(t) || t.closest?.(`[aria-controls="${CSS.escape(name)}"]`)) return;
      onClose();
    };
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', key);
    };
  }, [box, name, onClose]);
}

type DraftProps = { draft: BoardSelection; onDraft: (s: BoardSelection) => void };

function PickOne({ name, draft, onDraft }: DraftProps & { name: keyof typeof RADIOS }) {
  const { key, options } = RADIOS[name];
  return options.map((o) => (
    <PickRow
      key={o}
      id={`${name}-${o}`}
      name={name}
      value={o}
      label={o}
      radio
      checked={draft[key] === o}
      onChange={() => onDraft({ ...draft, [key]: o })}
    />
  ));
}

function PickSeveral({
  name,
  brands,
  query,
  draft,
  onDraft,
}: DraftProps & { name: 'Category' | 'Brands'; brands: string[]; query: string }) {
  const options = name === 'Category' ? CATEGORIES : brands.map((b) => ({ key: b, label: b }));
  const chosen = listOf(draft, name);
  const flip = (key: string) => {
    const next = chosen.includes(key) ? chosen.filter((c) => c !== key) : [...chosen, key];
    onDraft(name === 'Category' ? { ...draft, category: next as BoardCategory[] } : { ...draft, brands: next });
  };
  return options
    .filter((o) => o.label.toLowerCase().includes(query.trim().toLowerCase()))
    .map((o) => (
      <PickRow
        key={o.key}
        id={`board-${o.key}`}
        name={name}
        value={o.key}
        label={o.label}
        checked={chosen.includes(o.key)}
        onChange={() => flip(o.key)}
      />
    ));
}

const hasChoice = (s: BoardSelection, name: Name) =>
  isRadio(name) ? s[RADIOS[name].key] !== NO_FILTER[RADIOS[name].key] : listOf(s, name).length > 0;

function cleared(s: BoardSelection, name: Name): BoardSelection {
  if (isRadio(name)) return { ...s, [RADIOS[name].key]: NO_FILTER[RADIOS[name].key] };
  return { ...s, [name === 'Category' ? 'category' : 'brands']: [] };
}

function Popup({
  open,
  draft,
  applied,
  brands,
  onDraft,
  onClose,
  onSave,
}: DraftProps & {
  open: NonNullable<Open>;
  applied: BoardSelection;
  brands: string[];
  onClose: () => void;
  onSave: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const { name } = open;
  useCloseAway(ref, name, onClose);
  return createPortal(
    <div
      ref={ref}
      tabIndex={-1}
      className="filter-pop pop"
      id={name}
      role="dialog"
      aria-modal="false"
      aria-label={name}
      style={{
        position: 'absolute',
        zIndex: 100001,
        transform: `translate(${open.x}px, ${open.y}px)`,
        width: WIDTH,
        maxHeight: 440,
      }}
    >
      <BubbleTail x={open.tail} />
      {name === 'Brands' && <BrandSearch value={query} onChange={setQuery} />}
      <div className="filter-pop__scroll">
        {isRadio(name) ? (
          <PickOne name={name} draft={draft} onDraft={onDraft} />
        ) : (
          <PickSeveral name={name} brands={brands} query={query} draft={draft} onDraft={onDraft} />
        )}
      </div>
      <div className="filter-pop__foot">
        <button
          className="pill pill--plain pill--quiet"
          type="button"
          disabled={!hasChoice(draft, name)}
          onClick={() => onDraft(cleared(draft, name))}
        >
          Reset
        </button>
        <button className="pill pill--plain" type="button" disabled={same(draft, applied)} onClick={onSave}>
          Save
        </button>
      </div>
    </div>,
    document.body,
  );
}

export function BrandSearch({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="filter-search">
      <SearchIcon />
      <input
        id="brand-filter-search"
        name="brand-filter-search"
        type="text"
        autoComplete="off"
        placeholder="Search brands"
        aria-label="Search brands"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
