'use client';

import { type ReactNode, type RefObject, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import FilterIcon from '@/components/icons/filter-icon';
import { Icon } from '@/components/icons/icon';
import { PickRow } from '@/components/ui/listing-filters/rows';
import type { BoardCategory } from '@/lib/data/types';
import { useModal } from '@/lib/hooks/use-modal';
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
const flip = <T,>(list: T[], k: T) => (list.includes(k) ? list.filter((c) => c !== k) : [...list, k]);

type Opener = RefObject<HTMLButtonElement | null>;

function Sheet({
  title,
  short,
  onClose,
  opener,
  extra,
  foot,
  level = 0,
  children,
}: {
  title: string;
  short?: boolean;
  onClose: () => void;
  opener: Opener;
  extra?: ReactNode;
  foot: ReactNode;
  level?: number;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  useModal(panel, true, onClose, opener);
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: the dimmed page only repeats the Close button and Escape (useModal). */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes the sheet from the keyboard (useModal). */}
      <div className="board-shade" style={{ zIndex: 100000 + level * 2, opacity: shown ? 1 : 0 }} onClick={onClose} />
      <div
        ref={panel}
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

const Done = ({ disabled, onClick, children }: { disabled: boolean; onClick: () => void; children: string }) => (
  <button className="pill pill--plain" type="button" disabled={disabled} onClick={onClick}>
    {children}
  </button>
);

function Choices({ draft, onSet }: { draft: BoardSelection; onSet: (part: Partial<BoardSelection>) => void }) {
  return (
    <>
      <Chips
        title="Sort by"
        radio
        options={RADIOS['Sort by'].options.map((o) => ({ key: o, label: o }))}
        chosen={[draft.sort]}
        onPick={(o) => onSet({ sort: o as BoardSelection['sort'] })}
      />
      <Chips
        title="Category"
        options={CATEGORIES}
        chosen={draft.category}
        onPick={(k) => onSet({ category: flip(draft.category, k as BoardCategory) })}
      />
      <PickRow
        id="exclude-unavailable-products"
        name="availability"
        value="available"
        label="Available items only"
        checked={draft.availability === 'Only available items'}
        onChange={() =>
          onSet({ availability: draft.availability === 'All items' ? 'Only available items' : 'All items' })
        }
      />
      <PickRow
        id="show-only-deals-products"
        name="offers"
        value="deals"
        label="Deals"
        checked={draft.offers === 'Deals'}
        onChange={() => onSet({ offers: draft.offers === 'Deals' ? 'All prices' : 'Deals' })}
      />
    </>
  );
}

function BrandsSheet({
  brands,
  saved,
  opener,
  onSave,
  onClose,
}: {
  brands: string[];
  saved: string[];
  opener: Opener;
  onSave: (picked: string[]) => void;
  onClose: () => void;
}) {
  const [picked, setPicked] = useState(saved);
  const [query, setQuery] = useState('');
  return (
    <Sheet
      title="Brands"
      level={1}
      onClose={onClose}
      opener={opener}
      foot={
        <Done disabled={same(picked, saved)} onClick={() => onSave(picked)}>
          Save
        </Done>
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
  );
}

function FilterSheets({
  brands,
  applied,
  opener,
  onClose,
}: {
  brands: string[];
  applied: BoardSelection;
  opener: Opener;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(applied);
  const [pickingBrands, setPickingBrands] = useState(false);
  const brandsButton = useRef<HTMLButtonElement>(null);
  const set = (part: Partial<BoardSelection>) => setDraft((d) => ({ ...d, ...part }));
  const show = () => {
    setBoardSelection(draft);
    onClose();
  };
  const reset = !same(draft, NO_FILTER) && (
    <button className="board-reset" type="button" onClick={() => setDraft(NO_FILTER)}>
      Reset
    </button>
  );
  const foot = (
    <Done disabled={same(draft, applied)} onClick={show}>
      Show items
    </Done>
  );
  return (
    <>
      <Sheet title="Filter" short onClose={onClose} opener={opener} extra={reset} foot={foot}>
        <Choices draft={draft} onSet={set} />
        <button ref={brandsButton} className="board-brands" type="button" onClick={() => setPickingBrands(true)}>
          <span>See all brands</span>
          {draft.brands.length > 0 && <span className="filter-chip__count">{draft.brands.length}</span>}
          <Icon name="chevronRight" />
        </button>
      </Sheet>
      {pickingBrands && (
        <BrandsSheet
          brands={brands}
          saved={draft.brands}
          opener={brandsButton}
          onSave={(picked) => {
            set({ brands: picked });
            setPickingBrands(false);
          }}
          onClose={() => setPickingBrands(false)}
        />
      )}
    </>
  );
}

export default function BoardFiltersPhone({ brands }: { brands: string[] }) {
  const applied = useBoardSelection();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const count = applied.category.length + applied.brands.length;

  useEffect(() => () => setBoardSelection(NO_FILTER), []);

  return (
    <>
      <button
        ref={button}
        className="pill board-filter-button"
        type="button"
        aria-label="Filter board"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        Filter
        <span className="pill__arrow">{count ? count : <FilterIcon />}</span>
      </button>
      {open &&
        createPortal(
          <FilterSheets brands={brands} applied={applied} opener={button} onClose={() => setOpen(false)} />,
          document.body,
        )}
    </>
  );
}
