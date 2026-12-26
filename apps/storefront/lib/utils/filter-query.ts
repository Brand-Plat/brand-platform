export type FacetOption = {
  key: string;
  label: string;
  uriKey: string;
  swatch?: { hexCode?: string };
  children?: string[];
};
export type DiscreteFacet = {
  type: 'discrete';
  key: string;
  label: string;
  group: string | null;
  description: string | null;
  uriKey: string;
  options: FacetOption[];
};
export type RangeFacet = {
  type: 'range';
  key: string;
  label: string;
  group: string | null;
  description: string | null;
  min: number;
  max: number;
  fromKey: string;
  toKey: string;
  unit: string;
};
export type ToggleFacet = {
  type: 'toggle';
  key: string;
  label: string;
  group: string | null;
  description: string | null;
  uriKey: string;
};
export type Facet = DiscreteFacet | RangeFacet | ToggleFacet;

/** One filter button: a facet, or a group of them (Price = range + Sale + Free delivery). */
export type FilterButton = { id: string; label: string; facets: Facet[] };

/** What is chosen: option keys per discrete facet, a range, toggles on, and the order. */
export type Selection = {
  values: Record<string, string[]>;
  range: Record<string, [number, number]>;
  toggles: string[];
  sort: SortKey;
};

export type SortKey = 'POPULARITY' | 'NEW_IN' | 'PRICE_ASC' | 'PRICE_DESC' | 'SALE';
export const SORTS: { key: SortKey; label: string; order?: string; dir?: string }[] = [
  { key: 'POPULARITY', label: 'Most popular' },
  { key: 'NEW_IN', label: 'Newest', order: 'activation_date' },
  { key: 'PRICE_ASC', label: 'Lowest price', order: 'price', dir: 'asc' },
  { key: 'PRICE_DESC', label: 'Highest price', order: 'price', dir: 'desc' },
  { key: 'SALE', label: 'Sale', order: 'sale' },
];

const SWATCH: Record<string, string> = {
  GOLD: 'gold',
  SILVER: 'silver',
  MULTICOLORED: 'conic-gradient(#e5484d, #f5a524, #30a46c, #0074d9, #8e4ec6, #e5484d)',
};
export const swatchOf = (o: FacetOption): string | null => SWATCH[o.key] ?? o.swatch?.hexCode ?? null;

const GROUP_OF: Record<string, string> = {
  sales: 'prices',
  // biome-ignore-start lint/style/useNamingConvention: these keys are the facet keys in the saved listing files
  free_delivery: 'prices',
  shipped_by_brand: 'delivery',
  sold_by_brand: 'delivery',
  // biome-ignore-end lint/style/useNamingConvention: only the facet keys above
};

/** The filter buttons, in the facets' order: the ones of a group share a button. */
export function buttonsOf(facets: Facet[]): FilterButton[] {
  const out: FilterButton[] = [];
  for (const f of facets) {
    const group = f.group ?? GROUP_OF[f.key] ?? null;
    const id = group ?? f.key;
    const found = out.find((b) => b.id === id);
    if (found) found.facets.push(f);
    else out.push({ id, label: group === 'delivery' ? 'Delivery' : f.label, facets: [f] });
  }
  return out;
}

/**
 * A page's filter buttons: the ones its saved page shows
 * (`shown`), in that order and with those names, then the others. The facet
 * data can name a button otherwise: the size toggle is "Your sizes" where the
 * button reads "Size".
 */
export function buttonsAsShown(facets: Facet[], shown: { id: string; label: string }[]): FilterButton[] {
  const all = buttonsOf(facets);
  const first = shown.flatMap((s) => all.filter((b) => b.id === s.id).map((b) => ({ ...b, label: s.label })));
  return [...first, ...all.filter((b) => !first.some((f) => f.id === b.id))];
}

export const EMPTY: Selection = { values: {}, range: {}, toggles: [], sort: 'POPULARITY' };

const PATH_FACETS = ['brands', 'colors', 'sizes'] as const;
const isPathFacet = (key: string) => (PATH_FACETS as readonly string[]).includes(key);
const sizeIn = (v: string) => v.replace(/\./g, '~');
const sizeOut = (v: string) => v.replace(/~/g, '.');

/** A filter path segment's choices ("cotton_black_size-3"), or null when it isn't one. */
export function readSegment(segment: string, facets: Facet[]): Record<string, string[]> | null {
  const parts = segment.split('_');
  if (parts.length > 3 || (parts.length === 3 && !parts[2]!.startsWith('size-'))) return null;
  const values: Record<string, string[]> = {};
  parts.forEach((part, i) => {
    if (!part) return;
    const key = PATH_FACETS[i];
    const f = facets.find((x) => x.key === key);
    const wanted = (i === 2 ? part.slice('size-'.length) : part)
      .split('.')
      .map((v) => (i === 2 ? sizeOut(v) : v).toLowerCase());
    const keys =
      f?.type === 'discrete' ? f.options.filter((o) => wanted.includes(o.uriKey.toLowerCase())).map((o) => o.key) : [];
    if (keys.length) values[key!] = keys;
  });
  return parts.length === 1 && !values.brands ? null : values;
}

function optionsAsked(f: DiscreteFacet, q: URLSearchParams): string[] {
  const raw = q.get(f.uriKey);
  if (!raw) return [];
  const wanted = raw.split(raw.includes(',') || f.key === 'sizes' ? ',' : '.');
  return f.options.filter((o) => wanted.includes(o.uriKey)).map((o) => o.key);
}

function rangeAsked(f: RangeFacet, q: URLSearchParams): [number, number] | null {
  if (!q.has(f.fromKey) && !q.has(f.toKey)) return null;
  return [q.has(f.fromKey) ? Number(q.get(f.fromKey)) : f.min, q.has(f.toKey) ? Number(q.get(f.toKey)) : f.max];
}

function sortAsked(q: URLSearchParams): SortKey {
  const order = q.get('order');
  const dir = q.get('dir');
  return SORTS.find((s) => s.order === order && (s.dir ?? null) === (dir ?? null))?.key ?? 'POPULARITY';
}

/** The address's choices ("?length=short&price_from=20&order=price&dir=asc"), and the path segment's. */
export function readSelection(search: string | URLSearchParams, facets: Facet[], segment = ''): Selection {
  const q = new URLSearchParams(search);
  const sel: Selection = { values: {}, range: {}, toggles: [], sort: sortAsked(q) };
  const inPath = readSegment(segment, facets) ?? {};
  for (const f of facets) {
    if (f.type === 'discrete') {
      const keys = inPath[f.key] ?? optionsAsked(f, q);
      if (keys.length) sel.values[f.key] = keys;
    } else if (f.type === 'range') {
      const range = rangeAsked(f, q);
      if (range) sel.range[f.key] = range;
    } else if (q.get(f.uriKey) === 'true') sel.toggles.push(f.key);
  }
  return sel;
}

export const queryKeysOf = (f: Facet) => (f.type === 'range' ? [f.fromKey, f.toKey] : [f.uriKey]);

const chosenUris = (f: DiscreteFacet, sel: Selection) =>
  f.options
    .filter((o) => (sel.values[f.key] ?? []).includes(o.key))
    .map((o) => o.uriKey)
    .sort();

function segmentOf(sel: Selection, facets: Facet[]): string {
  const segment: string[] = ['', '', ''];
  for (const f of facets) {
    if (f.type !== 'discrete' || !isPathFacet(f.key)) continue;
    const uris = chosenUris(f, sel);
    if (uris.length)
      segment[PATH_FACETS.indexOf(f.key as (typeof PATH_FACETS)[number])] =
        f.key === 'sizes' ? `size-${uris.map(sizeIn).join('.')}` : uris.join('.');
  }
  while (segment.length && !segment.at(-1)) segment.pop();
  return segment.length ? `${segment.join('_')}/` : '';
}

function queryPartsOf(f: Facet, sel: Selection): [string, string][] {
  if (f.type === 'discrete') {
    const uris = chosenUris(f, sel);
    return uris.length ? [[f.uriKey, uris.join('.')]] : [];
  }
  if (f.type === 'toggle') return sel.toggles.includes(f.key) ? [[f.uriKey, 'true']] : [];
  const parts: [string, string][] = [];
  const r = sel.range[f.key];
  if (r && r[0] !== f.min) parts.push([f.fromKey, String(r[0])]);
  if (r && r[1] !== f.max) parts.push([f.toKey, String(r[1])]);
  return parts;
}

/**
 * The address of a selection on the page at `path` (without filters) with its
 * own query `own` ("?gender=4"): brands, colours and sizes in the
 * path, the rest in the query. `inPath` false keeps every filter in the query
 * (collections).
 */
export function selectionHref(path: string, own: string, sel: Selection, facets: Facet[], inPath = true): string {
  const q = new URLSearchParams(own);
  for (const k of ['p', 'order', 'dir', ...facets.flatMap(queryKeysOf)]) q.delete(k);
  const inQuery = facets.filter((f) => !(inPath && f.type === 'discrete' && isPathFacet(f.key)));
  const filters = inQuery.flatMap((f) => queryPartsOf(f, sel));
  for (const [k, v] of filters.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) q.append(k, v);
  const sort = SORTS.find((s) => s.key === sel.sort);
  if (sort?.order) q.set('order', sort.order);
  if (sort?.dir) q.set('dir', sort.dir);
  const query = q.toString().replace(/%2C/g, ',').replace(/%7E/gi, '~');
  return `${path}${inPath ? segmentOf(sel, facets) : ''}${query ? `?${query}` : ''}`;
}

/** How many choices a button carries (its badge). */
export function selectedCount(button: FilterButton, sel: Selection): number {
  let n = 0;
  for (const f of button.facets) {
    if (f.type === 'discrete') n += sel.values[f.key]?.length ?? 0;
    else if (f.type === 'range') n += sel.range[f.key] ? 1 : 0;
    else n += sel.toggles.includes(f.key) ? 1 : 0;
  }
  return n;
}

/** The brand list's labels: a brand with sub-brands reads "Acme (All)". */
export const optionLabel = (f: DiscreteFacet, o: FacetOption) =>
  f.key === 'brands' && o.children?.length ? `${o.label} (All)` : o.label;
