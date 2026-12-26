import {
  type DiscreteFacet,
  type FilterButton,
  type RangeFacet,
  type Selection,
  SORTS,
  type SortKey,
} from '@/lib/utils/filter-query';

/** What a closet product's filters read: discrete facet key → its option keys, its price, its toggles, and when it was added (YYYY-MM-DD). */
export type ClosetMatchable = { values: Record<string, string[]>; price: number; toggles: string[]; added: string };

/** Whether an item matches the selection, leaving out the filters in `skip` (a button's own). */
export function matches(item: ClosetMatchable, sel: Selection, skip: string[] = []): boolean {
  for (const [key, chosen] of Object.entries(sel.values))
    if (!skip.includes(key) && chosen.length && !chosen.some((v) => item.values[key]?.includes(v))) return false;
  for (const [key, [lo, hi]] of Object.entries(sel.range))
    if (!skip.includes(key) && (item.price < lo || item.price > hi)) return false;
  return sel.toggles.every((t) => skip.includes(t) || item.toggles.includes(t));
}

/** A button with only the options that have products under the other filters (and any already chosen), as listings offer them. */
export function offered(button: FilterButton, items: ClosetMatchable[], sel: Selection): FilterButton {
  const skip = button.facets.map((f) => f.key);
  const rest = items.filter((i) => matches(i, sel, skip));
  return {
    ...button,
    facets: button.facets.map((f) =>
      f.type === 'discrete'
        ? {
            ...f,
            options: f.options.filter(
              (o) => sel.values[f.key]?.includes(o.key) || rest.some((i) => i.values[f.key]?.includes(o.key)),
            ),
          }
        : f,
    ),
  };
}

/** The items in the chosen order: Most popular is the closet's own order, Newest the most recently added first. */
export function sorted<T extends ClosetMatchable>(items: T[], sort: SortKey): T[] {
  const list = [...items];
  if (sort === 'NEW_IN') list.sort((a, b) => b.added.localeCompare(a.added));
  else if (sort === 'PRICE_ASC') list.sort((a, b) => a.price - b.price);
  else if (sort === 'PRICE_DESC') list.sort((a, b) => b.price - a.price);
  else if (sort === 'SALE') list.sort((a, b) => Number(b.toggles.length > 0) - Number(a.toggles.length > 0));
  return list;
}

/** Whether anything is chosen, the order included. */
export const anyChosen = (sel: Selection) =>
  sel.sort !== 'POPULARITY' ||
  Object.values(sel.values).some((v) => v.length > 0) ||
  Object.keys(sel.range).length > 0 ||
  sel.toggles.length > 0;

const SALE = 'sales';
const LIST_KEYS = ['brands', 'product_groups'];
const PRICE = 'prices';

export function closetQuery(sel: Selection): string {
  const parts: [string, string][] = [];
  const range = sel.range[PRICE];
  if (range) {
    parts.push(['price_from', String(range[0])]);
    parts.push(['price_to', String(range[1])]);
  }
  for (const key of LIST_KEYS) {
    const v = sel.values[key];
    if (v?.length) parts.push([key, [...v].sort().join('.')]);
  }
  if (sel.toggles.includes(SALE)) parts.push(['sale', 'true']);
  parts.sort((a, b) => a[0].localeCompare(b[0]));
  const order = SORTS.find((s) => s.key === sel.sort);
  if (order?.order) parts.push(['order', order.order]);
  if (order?.dir) parts.push(['dir', order.dir]);
  return parts.map(([k, v]) => `${k}=${v}`).join('&');
}

type ClosetQuery = Record<string, string | undefined>;

function optionsAsked(f: DiscreteFacet, query: ClosetQuery): string[] {
  const asked = LIST_KEYS.includes(f.key) && query[f.key];
  if (!asked) return [];
  const wanted = asked.split('.');
  return f.options.filter((o) => wanted.includes(o.key)).map((o) => o.key);
}

function rangeAsked(f: RangeFacet, query: ClosetQuery): [number, number] | null {
  if (!query.price_from && !query.price_to) return null;
  const lo = Number(query.price_from ?? f.min);
  const hi = Number(query.price_to ?? f.max);
  const narrower = Number.isFinite(lo) && Number.isFinite(hi) && (lo !== f.min || hi !== f.max);
  return narrower ? [Math.min(lo, hi), Math.max(lo, hi)] : null;
}

/** The choice an address asks for, against the closet's filters: unknown values are dropped. */
export function readClosetQuery(query: ClosetQuery, filters: FilterButton[]): Selection {
  const sel: Selection = { values: {}, range: {}, toggles: [], sort: 'POPULARITY' };
  for (const f of filters.flatMap((b) => b.facets)) {
    if (f.type === 'discrete') {
      const known = optionsAsked(f, query);
      if (known.length) sel.values[f.key] = known;
    } else if (f.type === 'range') {
      const range = rangeAsked(f, query);
      if (range) sel.range[f.key] = range;
    } else if (f.key === SALE && query.sale === 'true') sel.toggles.push(SALE);
  }
  const sort = SORTS.find(
    (s) => s.order && s.order === query.order && (s.dir ?? undefined) === (query.dir ?? undefined),
  );
  if (sort) sel.sort = sort.key;
  return sel;
}
