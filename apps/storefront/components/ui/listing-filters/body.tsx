'use client';

import { useState } from 'react';
import SearchIcon from '@/components/icons/search-icon';
import { CheckRow, PickRow, PriceRange, Toggle } from '@/components/ui/listing-filters/rows';
import { clone } from '@/components/ui/listing-filters/state';
import { type DiscreteFacet, type FilterButton, type Selection, SORTS } from '@/lib/utils/filter-query';

type Props = { sel: Selection; onChange: (s: Selection) => void };

function Brands({ f, sel, onChange }: Props & { f: DiscreteFacet }) {
  const [query, setQuery] = useState('');
  const words = query.trim().toLowerCase();
  return (
    <>
      <div className="filter-search">
        <SearchIcon />
        <input
          type="text"
          name="brand-filter-search"
          autoComplete="off"
          placeholder="Search brand"
          aria-label="Search brand"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      {/* biome-ignore lint/a11y/useSemanticElements: a ul may only hold li, and PickRow draws the rows as div. */}
      <div className="filter-pop__scroll filter-pop__scroll--long" role="list">
        {f.options
          .filter((o) => o.label.toLowerCase().includes(words))
          .map((o) => (
            <CheckRow key={o.key} f={f} o={o} sel={sel} onChange={onChange} />
          ))}
      </div>
    </>
  );
}

/** What's in a filter, for its pop-up and its phone sheet: a list to tick, the price range with its switches, or (null) the order. `pills`: colours as pills instead of rows. */
export function Body({
  button,
  sel,
  onChange,
  pills = false,
}: Props & { button: FilterButton | null; pills?: boolean }) {
  if (!button)
    return (
      <div role="radiogroup" aria-label="Sort by">
        {SORTS.map((s) => (
          <PickRow
            key={s.key}
            radio
            id={`sorting-${s.key}`}
            name="sorting"
            value={s.key}
            label={s.label}
            checked={sel.sort === s.key}
            onChange={() => onChange({ ...clone(sel), sort: s.key })}
          />
        ))}
      </div>
    );
  const range = button.facets.find((f) => f.type === 'range');
  const list = button.facets.find((f) => f.type === 'discrete');
  if (range || !list)
    return (
      <>
        {range && <PriceRange f={range} sel={sel} onChange={onChange} />}
        {button.facets.map((f) => f.type === 'toggle' && <Toggle key={f.key} f={f} sel={sel} onChange={onChange} />)}
      </>
    );
  if (list.key === 'brands') return <Brands f={list} sel={sel} onChange={onChange} />;
  const asPills = pills && list.key === 'colors';
  return (
    <>
      {list.key === 'sizes' && (
        <p className="filter-note">
          We simplify sizing for you. When you select a size, we automatically include all matching sizes.
        </p>
      )}
      {/* biome-ignore lint/a11y/useSemanticElements: a ul may only hold li, and PickRow draws the rows as div. */}
      <div role="list" className={asPills ? 'pick-pills' : undefined}>
        {list.options.map((o) => (
          <CheckRow key={o.key} f={list} o={o} sel={sel} onChange={onChange} pill={asPills} />
        ))}
      </div>
    </>
  );
}
