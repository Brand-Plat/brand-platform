import 'server-only';

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { cache } from 'react';
import type { Product } from '@/components/home/types';
import { onContentChange } from '@/lib/data/content-reload';
import { allProducts, applyFilters, type LinkGroup, narrow, type Summary, stem } from '@/lib/data/listings';
import { hasSavedPage, savedGiftDesigns } from '@/lib/data/saved-pages';
import { namesIn, seedPath } from '@/lib/data/seed';
import { EMPTY, type Facet, readSelection, type Selection } from '@/lib/utils/filter-query';
import { type RowLink, rowHref } from '@/lib/utils/row-link';

type CollectionHeader = {
  title: string;
  subtitle: string | null;
  description: string | null;
  image: { alt: string; wide: string; narrow: string } | null;
  lowLogo?: boolean;
  designer?: boolean;
  follow?: string | undefined;
};
export type Collection = {
  id: string;
  path: string;
  header: CollectionHeader | null;
  filters: string[];
  facets?: Facet[];
  linkGroups: LinkGroup[];
  products: Product[];
  selection: Selection;
  title?: string;
  allFilters?: boolean;
};

const CONTENT = seedPath();
const SITE = 'https://www.brand.example';
const COLLECTION = /\/collections\/([A-Za-z0-9_-]+)/;
const FILTERS = ['Sort by', 'Category', 'Size', 'Brand', 'Colour', 'Price'];
const MAX = 84;

type Theme = { words?: string[]; cats?: string[]; minPrice?: number };
type Saved = Omit<Collection, 'products' | 'selection' | 'linkGroups'> & {
  products?: Product[];
  linkGroups?: LinkGroup[];
  shop?: 'women' | 'men';
  theme?: Theme;
  picks?: string[];
};
const read = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8')) as T;

let saved: Map<string, Saved> | null = null;
function savedCollections() {
  if (!saved) {
    saved = new Map();
    const dir = path.join(CONTENT, 'collections');
    for (const f of namesIn(dir))
      if (f.endsWith('.json')) {
        const c = read<Saved>(path.join(dir, f));
        saved.set(c.id, c);
      }
  }
  return saved;
}

type Card = {
  title?: string;
  subtitle?: string | null;
  description?: string | null;
  image?: { src?: string; wide?: string; narrow?: string; alt?: string } | null;
  lowLogo?: boolean | 'narrow';
  brand?: string | null;
  follow?: string;
  products?: Product[];
  shop?: 'women' | 'men' | 'kids' | undefined;
};
type BrandRows = { name: string; rows?: { banner?: Card & RowLink; products?: Product[] }[] };
let linked: Map<string, Card | null> | null = null;
onContentChange('collections', () => {
  saved = null;
  linked = null;
});
function linkedCollections() {
  if (!linked) {
    linked = new Map();
    const visit = (v: unknown, shop?: Card['shop']) => {
      if (Array.isArray(v)) return v.forEach((x) => visit(x, shop));
      if (!v || typeof v !== 'object') return;
      const o = v as Record<string, unknown>;
      const id = typeof o.href === 'string' ? o.href.match(COLLECTION)?.[1] : undefined;
      if (id) {
        const tile =
          !o.title && typeof o.name === 'string' && o.name
            ? ({ title: o.name, image: o.src ? { src: o.src as string } : null } as Card)
            : null;
        const card = typeof o.title === 'string' && o.title ? ({ ...(o as Card), shop } as Card) : tile;
        const worth = (c: Card | null | undefined) => (!c ? 0 : !c.products?.length ? 1 : c.shop ? 3 : 2);
        if (!linked!.has(id) || worth(card) > worth(linked!.get(id))) linked!.set(id, card);
      }
      Object.values(o).forEach((x) => visit(x, shop));
    };
    for (const dir of ['landing', 'home', 'navigation']) {
      for (const f of namesIn(path.join(CONTENT, dir)))
        if (f.endsWith('.json')) {
          const shop = dir === 'home' ? (['women', 'men', 'kids'] as const).find((s) => f === `${s}.json`) : undefined;
          visit(read(path.join(CONTENT, dir, f)), shop);
        }
    }
    for (const f of namesIn(path.join(CONTENT, 'explore'))) {
      if (!f.endsWith('.json') || f.endsWith('.phone.json')) continue;
      const page = read<BrandRows>(path.join(CONTENT, 'explore', f));
      const shop = (f.match(/-(women|men|kids)\.json$/)?.[1] ?? 'women') as Card['shop'];
      for (const { banner, products } of page.rows ?? []) {
        const id = banner && (rowHref(banner)?.match(COLLECTION)?.[1] ?? null);
        if (!id || !products?.length || linked.get(id)?.products?.length) continue;
        const brands = new Set(products.map((p) => p.brand));
        linked.set(id, {
          ...banner,
          products,
          shop,
          brand: brands.size === 1 ? products[0]!.brand : null,
          follow: page.name,
        });
      }
    }
  }
  return linked;
}

/** Whether this project has a page for a collection id. */
export function hasCollection(id: string): boolean {
  return savedCollections().has(id) || linkedCollections().has(id);
}

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};
const priceOf = (p: Summary) =>
  Number(p.price.find((x) => !x.strike && /Br/.test(x.text))?.text.replace(/[^0-9.]/g, '') ?? NaN);

const HOME = /cushion|blanket|throw|kitchen|bath|bedding|tableware|drink/i;
const KIDS = (p: Summary) => p.flags.some((f) => f.kind === 'KIDS');
/** Clothes, shoes and accessories for grown-ups. */
export const isFashion = (p: Summary) => !KIDS(p) && !HOME.test(`${p.category} ${p.name}`);
function themedProducts(seed: string, shop: 'women' | 'men', theme: Theme, picks: string[]): Summary[] {
  const pool = allProducts().filter((p) => p.shop === shop && p.image && !KIDS(p) && !HOME.test(p.category));
  const phrase = (s: string) =>
    ` ${s
      .toLowerCase()
      .replace(/[^a-z]+/g, ' ')
      .trim()} `;
  const words = (theme.words ?? []).map(phrase);
  const fits = (p: Summary) =>
    (theme.cats ?? []).includes(p.category) ||
    words.some((w) => phrase(p.name).includes(w)) ||
    (theme.minPrice !== undefined && priceOf(p) >= theme.minPrice);
  const order = new Map(picks.map((slug, i) => [slug, i]));
  const own = pool.filter((p) => order.has(p.slug)).sort((a, b) => order.get(a.slug)! - order.get(b.slug)!);
  const rest = pool
    .filter((p) => !order.has(p.slug) && fits(p))
    .sort((a, b) => hash(seed + a.slug) - hash(seed + b.slug));
  return [...own, ...rest].slice(0, MAX);
}

type Pick = Summary & { card?: Product };
function fromCard(card: Product, shop: 'women' | 'men'): Pick {
  const slug = new URL(card.href, SITE).pathname.replace(/^\/|\.html$/g, '');
  const parts = card.name.split(' - ');
  return {
    card,
    slug,
    href: card.href,
    brand: card.brand,
    name: card.name,
    image: { src: card.image.small, alt: card.image.alt },
    pictures: [],
    inStock: [],
    flags: card.flags,
    price: card.price,
    shop,
    hay: `${card.name} ${slug}`.toLowerCase(),
    category: '',
    brandSlug: '',
    sale: card.price.some((x) => x.strike),
    video: false,
    colour: parts.length > 1 ? parts[parts.length - 1]!.toLowerCase() : '',
    sizes: [],
    marks: card.flags,
    details: {},
    amount: Number(card.price.find((x) => !x.strike && /Br/.test(x.text))?.text.replace(/[^0-9.]/g, '') ?? 0),
  };
}

function bannerProducts(seed: string, card: Card): Pick[] {
  const shop = card.shop ?? 'women';
  const pool = allProducts().filter((p) => p.image && (shop === 'kids' ? KIDS(p) : p.shop === shop && !KIDS(p)));
  const codeOf = (address: string) => address.toLowerCase().match(/-([a-z0-9]{9}-[a-z0-9]{3})(?:\.html|$)/)?.[1];
  const byCode = new Map(allProducts().map((p) => [codeOf(p.slug), p]));
  const mine = (p: Product): Pick => {
    const ours = byCode.get(codeOf(p.href) ?? p.sku.toLowerCase());
    return ours?.image ? ours : fromCard(p, shop === 'men' ? 'men' : 'women');
  };
  const own = [...new Map((card.products ?? []).map(mine).map((p) => [p.slug, p])).values()];
  const ownSlugs = new Set(own.map((p) => p.slug));
  const brand = card.brand?.toLowerCase();
  const words = (card.title ?? '')
    .toLowerCase()
    .split(/[^a-z]+/)
    .map(stem)
    .filter((w) => w.length > 3);
  const fits = (p: Summary) => (brand ? p.brand.toLowerCase() === brand : words.some((w) => p.hay.includes(w)));
  const rest = pool
    .filter((p) => !ownSlugs.has(p.slug) && fits(p))
    .sort((a, b) => hash(seed + a.slug) - hash(seed + b.slug));
  return [...own, ...rest].slice(0, MAX);
}

/** Products of a shop for a page with this title, in that page's own stable order. */
export function pickProducts(seed: string, title: string, shop: 'women' | 'men' = 'women', max = MAX): Summary[] {
  let pool = allProducts().filter((p) => p.shop === shop && p.image);
  const under = title.match(/under\s*Br\s*([\d,]+)/i);
  if (under) pool = narrow(pool, (p) => priceOf(p) <= Number(under[1]!.replaceAll(',', '')));
  else {
    const words = title
      .toLowerCase()
      .split(/[^a-z]+/)
      .map(stem)
      .filter((w) => w.length > 3);
    pool = narrow(pool, (p) => words.some((w) => p.hay.includes(w)));
  }
  return [...pool].sort((a, b) => hash(seed + a.slug) - hash(seed + b.slug)).slice(0, max);
}

/** A catalogue product as a product card shows it. */
export const toCard = (p: Pick): Product =>
  p.card
    ? { ...p.card, sku: p.slug }
    : {
        sku: p.slug,
        href: p.href,
        brand: p.brand,
        name: p.name,
        image: { alt: p.image?.alt ?? p.name, small: p.image?.src ?? '' },
        flags: p.flags,
        price: p.price.map((x) => ({
          text: x.text,
          sale: Boolean(x.sale),
          strike: Boolean(x.strike),
          ...(x.from ? { accent: true } : {}),
        })),
        benefit: null,
        hover: { picture: p.pictures[1]?.src ?? null, sizes: p.inStock },
      };

const followOf = (card: Card) =>
  card.brand ?? (card.shop && card.products?.length ? (card.follow ?? card.title) : undefined);

function rowHeader(id: string) {
  const card = linkedCollections().get(id);
  if (!card?.products?.length) return {};
  return { ...(card.lowLogo === true ? { lowLogo: true } : {}), ...(followOf(card) ? { follow: followOf(card) } : {}) };
}

const sharedFacets = () => [...savedCollections().values()].find((c) => c.facets?.length)?.facets ?? [];

function readCollection(id: string, search = ''): Collection | null {
  const own = savedCollections().get(id);
  let info: Saved;
  if (own)
    info = {
      ...own,
      header: own.header && { ...rowHeader(id), ...own.header },
      facets: own.facets ?? sharedFacets(),
      linkGroups: own.linkGroups ?? [...savedCollections().values()].find((c) => c.linkGroups)?.linkGroups ?? [],
    };
  else if (linkedCollections().has(id)) {
    const card = linkedCollections().get(id);
    const src = card?.image?.src ?? card?.image?.wide ?? null;
    info = {
      id,
      path: `/collections/${id}/`,
      header: card?.title
        ? {
            title: card.title,
            subtitle: card.subtitle ?? null,
            description: card.description ?? null,
            image: src ? { alt: card.image?.alt ?? '', wide: src, narrow: card.image?.narrow ?? src } : null,
            ...(card.lowLogo === true ? { lowLogo: true } : {}),
            ...(followOf(card) ? { follow: followOf(card) } : {}),
          }
        : null,
      filters: FILTERS,
      facets: sharedFacets(),
      linkGroups: [...savedCollections().values()][0]?.linkGroups ?? [],
    };
  } else return null;
  const facets = info.facets ?? [];
  const selection = facets.length ? readSelection(search, facets) : EMPTY;
  if (info.products) {
    const designs = savedGiftDesigns();
    const local = (href: string) =>
      hasSavedPage(href) || !designs.length ? href : designs[hash(href) % designs.length];
    return {
      ...info,
      linkGroups: info.linkGroups ?? [],
      selection,
      products: info.products.map((p) => ({ ...p, href: local(p.href)! })),
    };
  }
  const card = linkedCollections().get(id);
  const picked = info.theme
    ? themedProducts(id, info.shop ?? 'women', info.theme, info.picks ?? [])
    : card?.products?.length
      ? bannerProducts(id, card)
      : pickProducts(id, info.header?.title ?? id);
  const { theme: _theme, picks: _picks, shop: _shop, ...page } = info;
  return {
    ...page,
    linkGroups: page.linkGroups ?? [],
    selection,
    products: applyFilters(picked, selection, facets).map(toCard),
  };
}

/** The id in a collection address ("https://www.brand.example/collections/<id>/?order=…"), or null. */
export const collectionId = (href: string): string | null =>
  new URL(href, SITE).pathname.match(/^\/collections\/([A-Za-z0-9_-]+)\/?$/)?.[1] ?? null;

/** readCollection, read once per request (React cache). */
export const getCollection = cache(readCollection);
