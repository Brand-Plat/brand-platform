import type { DiscreteFacet, FilterButton, Selection } from '@/lib/utils/filter-query';

export const SORT_ID = 'sort';
export const clone = (s: Selection): Selection => ({
  values: { ...s.values },
  range: { ...s.range },
  toggles: [...s.toggles],
  sort: s.sort,
});
export const same = (a: Selection, b: Selection) => JSON.stringify(a) === JSON.stringify(b);

/** The part of a selection one button controls, cleared. */
export function cleared(sel: Selection, button: FilterButton | null): Selection {
  const next = clone(sel);
  if (!button) next.sort = 'POPULARITY';
  else
    for (const f of button.facets) {
      delete next.values[f.key];
      delete next.range[f.key];
      next.toggles = next.toggles.filter((k) => k !== f.key);
    }
  return next;
}
export const hasChoice = (sel: Selection, button: FilterButton | null) =>
  button
    ? button.facets.some((f) => sel.values[f.key]?.length || sel.range[f.key] || sel.toggles.includes(f.key))
    : sel.sort !== 'POPULARITY';

export function toggleValue(sel: Selection, f: DiscreteFacet, key: string): Selection {
  const next = clone(sel);
  const now = next.values[f.key] ?? [];
  next.values[f.key] = now.includes(key) ? now.filter((k) => k !== key) : [...now, key];
  if (!next.values[f.key]!.length) delete next.values[f.key];
  return next;
}
