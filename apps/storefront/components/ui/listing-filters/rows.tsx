'use client';

import { type CSSProperties, type PointerEvent, useId, useRef, useState } from 'react';
import { clone, toggleValue } from '@/components/ui/listing-filters/state';
import {
  type DiscreteFacet,
  optionLabel,
  type RangeFacet,
  type Selection,
  swatchOf,
  type ToggleFacet,
} from '@/lib/utils/filter-query';

type Choice<F> = { f: F; sel: Selection; onChange: (s: Selection) => void };

/** A row to tick (or, with `radio`, to choose one of); as a `pill` it is filled in once chosen. */
export function PickRow({
  id,
  name,
  value,
  label,
  checked,
  onChange,
  radio = false,
  pill = false,
  swatch,
}: {
  id: string;
  name: string;
  value: string;
  label: string;
  checked: boolean;
  onChange: () => void;
  radio?: boolean;
  pill?: boolean;
  swatch?: string | null;
}) {
  return (
    <div className={`pick${pill ? ' pick--pill' : ''}`} role={radio ? undefined : 'listitem'}>
      <input
        id={id}
        type={radio ? 'radio' : 'checkbox'}
        value={value}
        name={name}
        checked={checked}
        onChange={onChange}
      />
      <label htmlFor={id}>
        {swatch && <span className="pick__swatch" aria-hidden="true" style={{ background: swatch }} />}
        <span className="pick__name">{label}</span>
        {!pill && <span className={`pick__mark${radio ? ' pick__mark--one' : ''}`} aria-hidden="true" />}
      </label>
    </div>
  );
}

/** One of a filter's options. */
export function CheckRow({
  f,
  o,
  sel,
  onChange,
  pill = false,
}: Choice<DiscreteFacet> & { o: DiscreteFacet['options'][number]; pill?: boolean }) {
  return (
    <PickRow
      id={`${f.key}-${o.key}`}
      name={f.key}
      value={o.key}
      label={optionLabel(f, o)}
      checked={sel.values[f.key]?.includes(o.key) ?? false}
      onChange={() => onChange(toggleValue(sel, f, o.key))}
      pill={pill}
      swatch={f.key === 'colors' ? swatchOf(o) : null}
    />
  );
}

/** A filter that is on or off ("Sale"), with a line about it on some. */
export function Toggle({ f, sel, onChange }: Choice<ToggleFacet>) {
  const id = useId();
  const on = sel.toggles.includes(f.key);
  return (
    <div className="filter-switch">
      <label htmlFor={id}>{f.label}</label>
      <input
        id={id}
        type="checkbox"
        // biome-ignore lint/a11y/useAriaPropsForRole: a native checkbox gives its own state, and ARIA in HTML says not to add aria-checked to it.
        role="switch"
        className="switch"
        checked={on}
        aria-describedby={f.description ? `${id}-about` : undefined}
        onChange={() =>
          onChange({ ...clone(sel), toggles: on ? sel.toggles.filter((k) => k !== f.key) : [...sel.toggles, f.key] })
        }
      />
      {f.description && <p id={`${id}-about`}>{f.description}</p>}
    </div>
  );
}

function PriceBox({
  label,
  unit,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <label className="price-box">
      {label}
      <span>
        {unit}
        <input
          type="text"
          inputMode="numeric"
          enterKeyHint="done"
          maxLength={String(max).length + 1}
          aria-description={`Enter a number between ${min} and ${max}`}
          value={typed ?? value}
          onChange={(e) => {
            const text = e.target.value.replace(/\D/g, '');
            setTyped(text);
            if (text && Number(text) >= min && Number(text) <= max) onChange(Number(text));
          }}
          onBlur={() => setTyped(null)}
        />
      </span>
    </label>
  );
}

/** The lowest and the highest price: two boxes to type in, and a line with a handle for each. */
export function PriceRange({ f, sel, onChange }: Choice<RangeFacet>) {
  const [low, high] = sel.range[f.key] ?? [f.min, f.max];
  const set = (from: number, to: number) => {
    const next = clone(sel);
    if (from === f.min && to === f.max) delete next.range[f.key];
    else next.range[f.key] = [from, to];
    onChange(next);
  };
  const setLow = (v: number) => set(Math.min(v, high - 1), high);
  const setHigh = (v: number) => set(low, Math.max(v, low + 1));

  const held = useRef(setLow);
  const priceAt = (e: PointerEvent<HTMLElement>) => {
    const { left, width } = e.currentTarget.getBoundingClientRect();
    const share = Math.min(1, Math.max(0, (e.clientX - left) / width));
    return Math.round(f.min + share * (f.max - f.min));
  };
  const press = (e: PointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    const price = priceAt(e);
    const nearLow = price - low <= high - price;
    e.currentTarget.setPointerCapture(e.pointerId);
    (nearLow ? setLow : setHigh)(price);
    held.current = nearLow ? setLow : setHigh;
  };
  const share = (v: number) => `${((v - f.min) / Math.max(1, f.max - f.min)) * 100}%`;
  return (
    <>
      <div className="price-boxes">
        <PriceBox label="Lowest price" unit={f.unit} value={low} min={f.min} max={high - 1} onChange={setLow} />
        <PriceBox label="Highest price" unit={f.unit} value={high} min={low + 1} max={f.max} onChange={setHigh} />
      </div>
      <div
        className="price-line"
        style={{ '--from': share(low), '--to': share(high) } as CSSProperties}
        onPointerDown={press}
        onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && held.current(priceAt(e))}
      >
        <input
          type="range"
          aria-label="Lowest price"
          min={f.min}
          max={f.max}
          value={low}
          onChange={(e) => setLow(Number(e.target.value))}
        />
        <input
          type="range"
          aria-label="Highest price"
          min={f.min}
          max={f.max}
          value={high}
          onChange={(e) => setHigh(Number(e.target.value))}
        />
      </div>
    </>
  );
}
