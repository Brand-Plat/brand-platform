'use client';

import { type ReactNode, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import FilterIcon from '@/components/icons/filter-icon';
import { Icon } from '@/components/icons/icon';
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
import { BrandSearch } from './board-filters';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function Sheet({
  title,
  short,
  onClose,
  extra,
  foot,
  level = 0,
  children,
}: {
  title: string;
  short?: boolean;
  onClose: () => void;
  extra?: ReactNode;
  foot: ReactNode;
  level?: number;
  children: ReactNode;
}) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <>
      <div className="board-shade" style={{ zIndex: 100000 + level * 2, opacity: shown ? 1 : 0 }} onClick={onClose} />
      <div
        className={`filter-sheet${short ? ' filter-sheet--short' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        style={{
          zIndex: 100001 + level * 2,
          transform: shown ? 'none' : 'translateY(100%)',
          transition: 'transform 0.3s cubic-bezier(0.23, 1, 0.32, 1)',
        }}
      >
        <div className="filter-sheet__head">
          <h2>{title}</h2>
          {extra}
          <button type="button" aria-label="Close" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        <div className="filter-sheet__body">{children}</div>
        <div className="filter-sheet__foot">{foot}</div>
      </div>
    </>
  );
}

function Chips({
  title,
  radio,
  options,
  chosen,
  onPick,
}: {
  title: string;
  radio?: boolean;
  options: readonly { key: string; label: string }[];
  chosen: string[];
  onPick: (key: string) => void;
}) {
  return (
    <div className="board-chips">
      <h3>{title}</h3>
      {/* biome-ignore lint/a11y/useAriaPropsSupportedByRole: both roles take a name. */}
      <div role={radio ? 'radiogroup' : 'group'} aria-label={title}>
        {options.map((o) => (
          // biome-ignore lint/a11y/useAriaPropsSupportedByRole: both roles can be checked.
          <button
            key={o.key}
            type="button"
            id={`filter-${o.key}`}
            className={`filter-chip${chosen.includes(o.key) ? ' filter-chip--on' : ''}`}
            role={radio ? 'radio' : 'checkbox'}
            aria-checked={chosen.includes(o.key)}
            onClick={() => onPick(o.key)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function BoardFiltersPhone({ brands }: { brands: string[] }) {
  const applied = useBoardSelection();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<BoardSelection>(NO_FILTER);
  const [picked, setPicked] = useState<string[] | null>(null);
  const [query, setQuery] = useState('');

  useEffect(() => () => setBoardSelection(NO_FILTER), []);
  useEffect(() => {
    if (!open) return;
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (picked) setPicked(null);
      else setOpen(false);
    };
    document.addEventListener('keydown', key);
    return () => {
      document.body.style.overflow = before;
      document.removeEventListener('keydown', key);
    };
  }, [open, picked]);

  const close = () => {
    setPicked(null);
    setOpen(false);
  };
  const set = (part: Partial<BoardSelection>) => setDraft((d) => ({ ...d, ...part }));
  const flip = <T,>(list: T[], k: T) => (list.includes(k) ? list.filter((c) => c !== k) : [...list, k]);
  const count = applied.category.length + applied.brands.length;

  return (
    <>
      <button
        className="pill board-filter-button"
        type="button"
        aria-label="Filter board"
        aria-expanded={open}
        onClick={() => {
          setDraft(applied);
          setOpen(true);
        }}
      >
        Filter
        <span className="pill__arrow">{count ? count : <FilterIcon />}</span>
      </button>
      {open &&
        createPortal(
          <>
            <Sheet
              title="Filter"
              short
              onClose={close}
              extra={
                !same(draft, NO_FILTER) && (
                  <button className="board-reset" type="button" onClick={() => setDraft(NO_FILTER)}>
                    Reset
                  </button>
                )
              }
              foot={
                <button
                  className="pill pill--plain"
                  type="button"
                  disabled={same(draft, applied)}
                  onClick={() => {
                    setBoardSelection(draft);
                    close();
                  }}
                >
                  Show items
                </button>
              }
            >
              <Chips
                title="Sort by"
                radio
                options={RADIOS['Sort by'].options.map((o) => ({ key: o, label: o }))}
                chosen={[draft.sort]}
                onPick={(o) => set({ sort: o as BoardSelection['sort'] })}
              />
              <Chips
                title="Category"
                options={CATEGORIES}
                chosen={draft.category}
                onPick={(k) => set({ category: flip(draft.category, k as BoardCategory) })}
              />
              <PickRow
                id="exclude-unavailable-products"
                name="availability"
                value="available"
                label="Available items only"
                checked={draft.availability === 'Only available items'}
                onChange={() =>
                  set({ availability: draft.availability === 'All items' ? 'Only available items' : 'All items' })
                }
              />
              <PickRow
                id="show-only-deals-products"
                name="offers"
                value="deals"
                label="Deals"
                checked={draft.offers === 'Deals'}
                onChange={() => set({ offers: draft.offers === 'Deals' ? 'All prices' : 'Deals' })}
              />
              <button
                className="board-brands"
                type="button"
                onClick={() => {
                  setQuery('');
                  setPicked(draft.brands);
                }}
              >
                <span>See all brands</span>
                {draft.brands.length > 0 && <span className="filter-chip__count">{draft.brands.length}</span>}
                <Icon name="chevronRight" />
              </button>
            </Sheet>
            {picked && (
              <Sheet
                title="Brands"
                level={1}
                onClose={() => setPicked(null)}
                foot={
                  <button
                    className="pill pill--plain"
                    type="button"
                    disabled={same(picked, draft.brands)}
                    onClick={() => {
                      set({ brands: picked });
                      setPicked(null);
                    }}
                  >
                    Save
                  </button>
                }
              >
                <BrandSearch value={query} onChange={setQuery} />
                {brands
                  .filter((b) => b.toLowerCase().includes(query.trim().toLowerCase()))
                  .map((b) => (
                    <PickRow
                      key={b}
                      id={`board-${b}`}
                      name="Brands"
                      value={b}
                      label={b}
                      checked={picked.includes(b)}
                      onChange={() => setPicked(flip(picked, b))}
                    />
                  ))}
              </Sheet>
            )}
          </>,
          document.body,
        )}
    </>
  );
}
