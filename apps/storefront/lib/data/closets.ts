import 'server-only';

import fs from 'node:fs/promises';
import path from 'node:path';
import { cache } from 'react';
import type { Closet, ClosetPageData, ClosetProduct as Product } from '@/components/closet/types';
import type { ClosetItem } from '@/components/creator/types';
import { seedPath } from '@/lib/data/seed';
import { anyChosen, matches, readClosetQuery, sorted } from '@/lib/utils/closet-filters';
import type { FacetOption, FilterButton } from '@/lib/utils/filter-query';

const DIR = seedPath('closets');

export const getCloset = cache(async (id: string): Promise<Closet | null> => {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  try {
    return JSON.parse(await fs.readFile(path.join(DIR, `${id}.json`), 'utf8')) as Closet;
  } catch {
    return null;
  }
});

const CLOSET_GROUPS = [
  { value: 'clothing', label: 'Clothes' },
  { value: 'shoe', label: 'Shoes' },
  { value: 'accessoires', label: 'Accessories' },
  { value: 'underwear', label: 'Underwear' },
] as const;
export type ClosetGroup = (typeof CLOSET_GROUPS)[number]['value'];

const SHOE =
  /trainer|shoe|heel|\bboots?\b|ankle boot|mule|sandal|slip-on|lace-up|pump|loafer|espadrille|wellies|slide|clog|moccasin|slipper|flip flop/i;
const UNDERWEAR = /\bbra\b|thong|brief|trunks|boxer|pyjama|nightie|sock|tights$|undershirt|knickers|slip$/i;
const ACCESSORY =
  /glasses|goggles|\bcap\b|hat$|beanie|\bbags?\b|handbag|clutch|rucksack|backpack|belt|watch|scarf|foulard|\btie\b|glove|mitten|earring|necklace|pendant|bracelet|\bring\b|helmet|towel|accessor|miscellaneous sports|wallet|umbrella|arm warmers/i;

function productGroup(product: Product): ClosetGroup {
  const parts = product.image.alt.split(' - ');
  const type = (parts.length > 1 ? parts[parts.length - 2]! : parts[0]!).split(', ').pop()!.trim();
  if (UNDERWEAR.test(type) && !/running tights|sports? tights/i.test(type)) return 'underwear';
  if (SHOE.test(type)) return 'shoe';
  if (ACCESSORY.test(type)) return 'accessoires';
  return 'clothing';
}

const PAGE_SIZE = 84;

function chosenPage(products: Product[], asked: string | undefined): ClosetPageData | null {
  const count = Math.max(1, Math.ceil(products.length / PAGE_SIZE));
  const n = asked ? Number(asked) : 1;
  if (!Number.isInteger(n) || n < 1 || n > count) return null;
  return {
    cursor: n > 1 ? String(n) : null,
    label: `Page ${n} of ${count}`,
    products: products.slice((n - 1) * PAGE_SIZE, n * PAGE_SIZE),
    next: n < count ? String(n + 1) : null,
    prev: n > 1 ? String(n - 1) : null,
    filtered: true,
  };
}

export async function closetPage(
  closet: Closet,
  query: Record<string, string | undefined>,
): Promise<ClosetPageData | null> {
  const { filters, pool } = await closetFilters(closet);
  const sel = readClosetQuery(query, filters);
  if (anyChosen(sel)) {
    const items = sorted(
      pool.filter((i) => matches(i, sel)),
      sel.sort,
    );
    return chosenPage(
      items.map((i) => i.product),
      query.a,
    );
  }
  if (query.a) return closet.pages.find((p) => p.cursor === query.a) ?? null;
  if (query.b) {
    const i = closet.pages.findIndex((p) => p.prev === query.b);
    return i > 0 ? closet.pages[i - 1]! : null;
  }
  return closet.pages[0]!;
}

const SALE = 'sales';

function priceOf(product: Product): number {
  const part = product.price.find((p) => !p.strike && /\d/.test(p.text)) ?? product.price[0];
  return Number(part?.text.replace(/[^\d.]/g, '')) || 0;
}

const brandKey = (brand: string) =>
  brand
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const facet = (key: string, label: string, options: FacetOption[]) => ({
  type: 'discrete' as const,
  key,
  label,
  group: null,
  description: null,
  uriKey: key,
  options,
});

/** The closet's filters, as a category page draws them: Category, Brand and Price (with Sale); Sort by comes first. */
export const closetFilters = cache(async (closet: Closet): Promise<{ filters: FilterButton[]; pool: ClosetItem[] }> => {
  const seen = new Set<string>();
  const unique = closet.pages.flatMap((p) => p.products).filter((p) => !seen.has(p.href) && Boolean(seen.add(p.href)));
  const pool: ClosetItem[] = unique.map((product) => ({
    product,
    // biome-ignore lint/style/useNamingConvention: product_groups is the filter's name in the shop's addresses (closetQuery)
    values: { product_groups: [productGroup(product)], brands: [brandKey(product.brand)] },
    price: priceOf(product),
    added: product.added ?? '',
    toggles: product.price.some((p) => p.sale && !p.accent) ? [SALE] : [],
  }));
  const has = (key: string, value: string) => pool.some((i) => i.values[key]!.includes(value));
  const brands = [...new Map(unique.map((p) => [brandKey(p.brand), p.brand])).entries()]
    .sort((a, b) => a[1].localeCompare(b[1], 'en', { sensitivity: 'base' }))
    .map(([key, label]) => ({ key, label, uriKey: key }));
  const prices = pool.map((i) => i.price).filter((p) => p > 0);
  const filters: FilterButton[] = [
    {
      id: 'product_groups',
      label: 'Category',
      facets: [
        facet(
          'product_groups',
          'Category',
          CLOSET_GROUPS.filter((g) => has('product_groups', g.value)).map((g) => ({
            key: g.value,
            label: g.label,
            uriKey: g.value,
          })),
        ),
      ],
    },
    { id: 'brands', label: 'Brand', facets: [facet('brands', 'Brand', brands)] },
    {
      id: 'prices',
      label: 'Price',
      facets: [
        {
          type: 'range',
          key: 'prices',
          label: 'Price',
          group: null,
          description: null,
          min: Math.floor(Math.min(...prices)),
          max: Math.ceil(Math.max(...prices)),
          fromKey: 'price_from',
          toKey: 'price_to',
          unit: 'Br',
        },
        { type: 'toggle', key: SALE, label: 'Sale', group: null, description: null, uriKey: 'sale' },
      ],
    },
  ];
  return { filters, pool };
});
