import 'server-only';

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { formatMoney } from '@repo/contracts/money';
import { cache } from 'react';
import type { ProductPageData } from '@/components/product/types';
import { onContentChange } from '@/lib/data/content-reload';
import { anyChosen, type Matchable, matching, offered } from '@/lib/data/facet-match';
import {
  addedProducts,
  categoryName,
  discountOf,
  liveFlags,
  liveItem,
  liveVersion,
  type NewProduct,
} from '@/lib/data/live';
import { entriesIn, namesIn, seedPath } from '@/lib/data/seed';
import {
  EMPTY,
  type Facet,
  queryKeysOf,
  readSegment,
  readSelection,
  type Selection,
  selectionHref,
} from '@/lib/utils/filter-query';
import type { Shop } from '@/lib/utils/shop';
import categories from '@/seed/navigation/categories.json';
import menuPages from '@/seed/navigation/listing-pages.json';

export type Part = string | { text: string; href: string };
export type SeoBlock = { tag: 'h2' | 'h3' | 'p'; parts: Part[] } | { tag: 'ul'; items: Part[][] };
export type Crumb = { name: string; href: string };
export type TreeNode = { name: string; href?: string; current?: boolean; disabled?: boolean; children?: TreeNode[] };
type Filter = { label: string; selected?: number | undefined };
type QuickFilter = Filter & { kind: string };
type SideFilter = Filter & { id: string; more?: boolean };
export type LinkGroup = {
  title: string;
  more: { text: string; href: string } | null;
  links: { title: string; link: string; text: string }[];
};

type ListingInfo = {
  path: string;
  search: string;
  shop: Shop;
  metaTitle: string;
  title: string;
  heading: string;
  breadcrumbs: Crumb[];
  back: { name: string; href: string } | null;
  chips: Crumb[];
  tree: TreeNode[] | null;
  categoriesToggle?: boolean;
  quickFilters: QuickFilter[];
  sideFilters: SideFilter[];
  seo: SeoBlock[] | null;
  linkGroups: LinkGroup[];
  facets?: Facet[];
  query?: string;
  titleBrand?: { name: string; href: string };
  brandPage?: string;
};

export type PricePart = { text: string; sale?: boolean; strike?: boolean; from?: boolean };
export type Tile = {
  slug: string;
  href: string;
  brand: string;
  name: string;
  image: { src: string; alt: string } | null;
  pictures: { src: string; alt: string }[];
  inStock: string[];
  flags: { kind: string; label: string }[];
  price: PricePart[];
};

export type Listing = ListingInfo & {
  href: string;
  moved?: string;
  tiles: Tile[];
  total: number;
  page: number;
  pages: number;
  facets: Facet[];
  selection: Selection;
  empty?: { reset: string; others: Tile[] };
};

const PAGE_SIZE = 84;
const SITE = 'https://www.brand.example';
const CONTENT = seedPath();
const PAGES = path.join(process.cwd(), 'content', 'pages');
const SHOP_PATH: Record<Shop, string> = { women: '/women/', men: '/men/', kids: '/kids/' };
const SHOP_LABEL: Record<Shop, string> = { women: 'Women', men: 'Men', kids: 'Kids' };

const read = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8')) as T;
const sitePath = (href: string) => new URL(href, SITE).pathname;

let saved: Map<string, ListingInfo> | null = null;
function savedListings() {
  if (!saved) {
    saved = new Map();
    const dir = path.join(CONTENT, 'listings');
    for (const f of namesIn(dir))
      if (f.endsWith('.json')) {
        const l = read<ListingInfo>(path.join(dir, f));
        const key = l.path + (l.search ?? '');
        if (!saved.has(key)) saved.set(key, l);
      }
  }
  return saved;
}

type MenuLink = { href: string; name: string };
type MenuEntry = { shop: Shop; tab: string; all: MenuLink | null; links: MenuLink[]; link: MenuLink };
const SHOP_OF: Record<string, Shop> = { 'women-home': 'women', 'men-home': 'men', 'kids-home': 'kids' };

const NOT_LISTING =
  /^\/[a-z-]+-home\/?$|^\/(home-lifestyle-hub|accessibility-statement|legal-notice|terms-of-use|messages|brand-|explore|releases|creator|outfits|reco-catalog|returns|your-|wardrobe|assistant|collections|campaigns|theme|release-calendar|stories|boards|brands\/|faq|cart\/|myprofile|myaccount|login|wishlist|womens-shoe-trends|giftvouchers|brand-newsletter|seasonal-edit|special-occasions|gift-ideas|gifts-for|wardrobe-essentials|adaptive-fashion|brands-by-brand|women-trainer-trends|men-trainer-trends|women-streetwear|men-streetwear|kids-streetwear|new-in-)/;
const isListingPath = (p: string) => /^\/[a-z0-9-]+\/([a-z0-9.-]+\/)?$/.test(p) && !NOT_LISTING.test(p);

type MenuTab = { name: string; href: string; columns: { links?: MenuLink[] }[] };
const isAllLink = (name: string) => /^(all|discover all)\b/i.test(name);
const isPlainListing = (href: string) => isListingPath(sitePath(href)) && !new URL(href, SITE).search;

function tabEntries({ name, href, columns }: MenuTab): { all: MenuLink | null; members: MenuLink[] } {
  const links = columns.flatMap((c) => c.links ?? []).filter((l) => l.href && isPlainListing(l.href));
  const tabPath = href ? sitePath(href) : '';
  const all =
    links.find((l) => sitePath(l.href) === tabPath) ??
    links.find((l) => isAllLink(l.name)) ??
    (href && isPlainListing(href) ? { href, name } : null);
  return { all, members: all && !links.includes(all) ? [all, ...links] : links };
}

function noteTab(entries: Map<string, MenuEntry>, shop: Shop, tab: MenuTab) {
  const { all, members } = tabEntries(tab);
  for (const link of members) {
    const p = sitePath(link.href);
    if (!entries.has(p) || link === all) entries.set(p, { shop, tab: tab.name, all, links: members, link });
  }
}

let menu: Map<string, MenuEntry> | null = null;
function menuListings() {
  if (!menu) {
    menu = new Map();
    for (const [key, tabs] of Object.entries(categories as Record<string, MenuTab[]>)) {
      const shop = SHOP_OF[key];
      if (shop) for (const tab of tabs) noteTab(menu, shop, tab);
    }
  }
  return menu;
}

let linked: Set<string> | null = null;
let parts: Set<string> | null = null;
const filesUnder = (dir: string): string[] =>
  entriesIn(dir).flatMap((e) =>
    e.isDirectory() ? filesUnder(path.join(dir, e.name)) : e.name.endsWith('.json') ? [path.join(dir, e.name)] : [],
  );
const withoutColour = (p: string) =>
  p.replace(/\/([a-z0-9.-]*)_[a-z-]+\/$/, (_, brand: string) => (brand ? `/${brand}/` : '/'));
const segmentsOf = (p: string) => p.split('/').filter(Boolean);
function linkedListing(address: string): { path: string; key: string } | null {
  let u: URL;
  try {
    u = new URL(address.replace(/&amp;/g, '&'), SITE);
  } catch {
    return null;
  }
  const p = withoutColour(u.pathname.endsWith('/') ? u.pathname : `${u.pathname}/`);
  return isListingPath(p) ? { path: p, key: p + listingQuery(u.search) } : null;
}
const listingsLinkedIn = (file: string) =>
  [...readFileSync(file, 'utf8').matchAll(/https:\/\/www\.brand\.example(\/[^"#\\]*)/g)].flatMap(
    (m) => linkedListing(m[1]!) ?? [],
  );
function linkedListings() {
  if (!linked) {
    const found = new Set<string>();
    linked = found;
    const segments = new Set(
      allProducts()
        .map((x) => x.brandSlug)
        .filter(Boolean),
    );
    parts = segments;
    for (const file of [...filesUnder(CONTENT), ...filesUnder(PAGES)])
      for (const listing of listingsLinkedIn(file)) {
        found.add(listing.key);
        for (const seg of segmentsOf(listing.path)) segments.add(seg);
      }
    for (const p of [...menuListings().keys(), ...savedListings().keys()])
      for (const seg of segmentsOf(new URL(p, SITE).pathname)) segments.add(seg);
  }
  return linked;
}
const madeOfParts = (p: string) => {
  linkedListings();
  return (
    isListingPath(p) &&
    p
      .split('/')
      .filter(Boolean)
      .every((seg) => parts!.has(seg))
  );
};

const isLinked = (p: string, search: string) =>
  linkedListings().has(p + listingQuery(search)) || linkedListings().has(p) || madeOfParts(p);

function partName(seg: string): string {
  if (seg.includes('.')) return seg.split('.').map(partName).join(' & ');
  const brand = allProducts().find((x) => x.brandSlug === seg);
  if (brand) return brand.brand;
  const entry = menuListings().get(`/${seg}/`);
  if (entry) return /^(all|discover all)\b/i.test(entry.link.name) ? titleCase(entry.tab) : entry.link.name;
  const words = seg
    .replace(/-online-shop$/, '')
    .replace(/^(womens|mens|kids)-(clothing|shoes)-/, '')
    .split('-')
    .filter(Boolean);
  return titleCase(words.join(' '));
}

function catalogueBrand(p: string): { name: string; slug: string; products: Summary[] } | null {
  const segs = p.split('/').filter(Boolean);
  if (segs.length !== 1) return null;
  const slug = segs[0];
  const products = allProducts().filter((x) => x.brandSlug === slug || x.brandSlug.startsWith(`${slug}-`));
  if (!products.length) return null;
  const exact = products.find((x) => x.brandSlug === slug);
  const name = exact?.brand ?? products[0]!.brand.split(' ').slice(0, slug!.split('-').length).join(' ');
  return { name, slug: slug!, products };
}

const KIDS_WORDS = /\b(kids?|child|children|junior|baby|boys?|girls?)\b/;

function brandCatalogue(p: string, search: string): ListingInfo | null {
  const brand = catalogueBrand(p);
  if (!brand) return null;
  const own = brand.products;
  const has: Record<Shop, boolean> = {
    women: own.some((x) => x.shop === 'women'),
    men: own.some((x) => x.shop === 'men'),
    kids: own.some((x) => KIDS_WORDS.test(x.hay)),
  };
  const title = `${brand.name} Catalogue`;
  return {
    path: p,
    search: listingQuery(search),
    shop: has.women ? 'women' : 'men',
    metaTitle: `${brand.name} Online Shop - Shop ${brand.name} | Brand`,
    title,
    heading: title,
    breadcrumbs: [],
    back: null,
    chips: [],
    tree: (['women', 'men', 'kids'] as Shop[]).map((s) =>
      has[s] ? { name: SHOP_LABEL[s], href: `${SHOP_PATH[s]}${brand.slug}/` } : { name: SHOP_LABEL[s], disabled: true },
    ),
    quickFilters: QUICK,
    sideFilters: SIDE,
    seo: null,
    linkGroups: savedListings().get(LINKS_FROM[has.women ? 'women' : 'men'])?.linkGroups ?? [],
  };
}

type MenuPage = { shop: Shop; metaTitle: string; title: string; heading: string; breadcrumbs: [string, string][] };
const MENU_PAGES = menuPages as unknown as Record<string, MenuPage>;

function fromMenuPage(own: MenuPage, p: string, search: string): ListingInfo {
  const breadcrumbs = own.breadcrumbs.map(([name, href]) => ({ name, href: SITE + href }));
  const back = breadcrumbs.at(-2) ?? null;
  return {
    path: p,
    search: listingQuery(search),
    shop: own.shop,
    metaTitle: own.metaTitle,
    title: own.title,
    heading: own.heading,
    breadcrumbs,
    back,
    chips: [],
    tree: null,
    quickFilters: QUICK,
    sideFilters: SIDE,
    seo: null,
    linkGroups: savedListings().get(LINKS_FROM[own.shop])?.linkGroups ?? [],
  };
}

function shopNamedIn(segment: string): Shop {
  if (/^mens-|^men\b/.test(segment)) return 'men';
  return /^kids/.test(segment) ? 'kids' : 'women';
}

function addressName(first: string, names: string[], q: string | null): string {
  if (q) return titleCase(q);
  if (names.length <= 1) return names[0] ?? 'All';
  const area = /^(home-lifestyle|women|men|kids)$/.test(first);
  return area ? names[1]! : `${names[1]} ${names[0]}`;
}

function fromAddress(p: string, search: string): ListingInfo {
  const own = MENU_PAGES[p + listingQuery(search)] ?? MENU_PAGES[p];
  if (own) return fromMenuPage(own, p, search);
  const catalogue = brandCatalogue(p, search);
  if (catalogue) return catalogue;
  const segs = p.split('/').filter(Boolean);
  const shop = shopNamedIn(segs[0]!);
  const names = segs.filter((x) => x !== 'all').map(partName);
  const name = addressName(segs[0]!, names, new URLSearchParams(search).get('q'));
  const here = { name, href: SITE + p + listingQuery(search) };
  const parent = segs.length > 1 && segs[0] !== 'all' ? { name: names[0]!, href: `${SITE}/${segs[0]}/` } : null;
  const breadcrumbs = [{ name: SHOP_LABEL[shop], href: SITE + SHOP_PATH[shop] }, ...(parent ? [parent] : []), here];
  const back = breadcrumbs.at(-2)!;
  return {
    path: p,
    search: listingQuery(search),
    shop,
    metaTitle: `${name} | Brand`,
    title: name,
    heading: name,
    breadcrumbs,
    back: { name: back.name, href: back.href },
    chips: [],
    tree: null,
    quickFilters: QUICK,
    sideFilters: SIDE,
    seo: null,
    linkGroups: savedListings().get(LINKS_FROM[shop])?.linkGroups ?? [],
  };
}

function listingQuery(search: string | URLSearchParams): string {
  const q = new URLSearchParams(search);
  q.delete('p');
  const s = q.toString();
  return s ? `?${decodeURIComponent(s)}` : '';
}

/** Whether this project has a listing page at a site path (e.g. "/womens-clothing/"), optionally with its query. */
export function hasListing(p: string, search = ''): boolean {
  return (
    savedListings().has(p + listingQuery(search)) ||
    savedListings().has(p) ||
    menuListings().has(p) ||
    filterPathOf(p, listingQuery(search)) !== null ||
    isLinked(p, search)
  );
}

/** The query the listing at a site path was saved with ("?sc=false&_q=linen%20shirt"), when it was only saved with one; else "". */
export const savedSearch = (p: string): string =>
  [...savedListings().keys()].find((k) => k.startsWith(`${p}?`))?.slice(p.length) ?? '';

const titleCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();

const QUICK: QuickFilter[] = [
  { kind: 'brand-drawer', label: 'Brand' },
  { kind: 'size-drawer', label: 'Size' },
  { kind: 'discrete-drawer', label: 'Colour' },
  { kind: 'range-filter', label: 'Price' },
  { kind: 'discrete-drawer', label: 'Material' },
];
const SIDE: SideFilter[] = [
  { id: 'brands', label: 'Brand' },
  { id: 'sizes', label: 'Size' },
  { id: 'colors', label: 'Colour' },
  { id: 'prices', label: 'Price' },
  { id: 'upper_materials', label: 'Material' },
  { id: 'seasons', label: 'Collection' },
];
const LINKS_FROM: Record<Shop, string> = {
  women: '/womens-clothing/',
  men: '/mens-sale/',
  kids: '/kids-clothing-dresses/',
};

function wayTo(p: string, nodes: TreeNode[], above: TreeNode[] = []): TreeNode[] | null {
  for (const n of nodes) {
    const way = [...above, n];
    if (n.href !== undefined && sitePath(n.href) === p && !new URL(n.href, SITE).search) return way;
    const below = n.children && wayTo(p, n.children, way);
    if (below) return below;
  }
  return null;
}

function distanceFrom(parent: TreeNode | undefined): number {
  if (parent?.current) return 0;
  const open = parent?.children?.filter((c) => c.current) ?? [];
  return open.length && !open.some((c) => c.children) ? 1 : 2;
}

type SavedWay = { from: ListingInfo & { tree: TreeNode[] }; way: TreeNode[] };
function nearestTree(p: string): SavedWay | null {
  let best: (SavedWay & { distance: number }) | null = null;
  for (const from of savedListings().values()) {
    const { tree } = from;
    if (from.search || !tree || !from.breadcrumbs.length) continue;
    const way = wayTo(p, tree);
    if (!way) continue;
    const distance = distanceFrom(way.at(-2));
    if (!best || distance < best.distance) best = { from: { ...from, tree }, way, distance };
    if (distance === 0) break;
  }
  return best;
}

function treeOpenAt({ from, way }: SavedWay): TreeNode[] {
  const target = way.at(-1)!;
  const fromName = from.breadcrumbs.at(-1)?.name;
  const close = (n: TreeNode): TreeNode => {
    const { children: _children, ...rest } = n;
    if (n.current && (n.children || n.name === fromName)) {
      const { current: _current, ...link } = rest;
      return { ...link, href: SITE + from.path };
    }
    return rest;
  };
  const rebuild = (nodes: TreeNode[], depth: number): TreeNode[] =>
    nodes.map((n) => {
      if (n === target)
        return { name: n.name, current: true, ...(n.children ? { children: n.children.map(close) } : {}) };
      if (n === way[depth]) {
        const { current: _current, ...rest } = n;
        return { ...rest, href: n.href ?? SITE + from.path, children: rebuild(n.children!, depth + 1) };
      }
      return close(n);
    });
  return rebuild(from.tree, 0);
}

function fromSavedTree(p: string): ListingInfo | null {
  const best = nearestTree(p);
  if (!best) return null;
  const { from, way } = best;
  const target = way.at(-1)!;
  const tree = treeOpenAt(best);
  const name = target.name;
  const here = { name, href: SITE + p };
  const above = way
    .slice(0, -1)
    .map((n) => ({ name: n.name, href: n.href ? new URL(n.href, SITE).href : SITE + from.path }));
  const breadcrumbs = [...from.breadcrumbs.slice(0, 1), ...above, here];
  const back = breadcrumbs.at(-2)!;
  const parentPage = above.length ? savedListings().get(sitePath(above.at(-1)!.href)) : undefined;
  const filters = parentPage ?? from;
  return {
    path: p,
    search: '',
    shop: from.shop,
    metaTitle: `${name} | Brand`,
    title: name,
    heading: name,
    breadcrumbs,
    back: { name: back.name, href: back.href },
    chips: [],
    tree,
    quickFilters: filters.quickFilters,
    sideFilters: filters.sideFilters,
    seo: null,
    linkGroups: from.linkGroups,
    ...(filters.facets ? { facets: filters.facets } : {}),
  };
}

function fromMenu(p: string, e: MenuEntry): ListingInfo {
  const isAll = e.all && sitePath(e.all.href) === p;
  const tabName = titleCase(e.tab);
  const name = isAll ? tabName : e.link.name;
  const parent = e.all && !isAll ? { name: tabName, href: new URL(e.all.href, SITE).href } : null;
  const here = { name, href: SITE + p };
  const breadcrumbs = [{ name: SHOP_LABEL[e.shop], href: SITE + SHOP_PATH[e.shop] }, ...(parent ? [parent] : []), here];
  const back = breadcrumbs.at(-2)!;
  const others = e.links.filter((l) => l !== e.all && sitePath(l.href) !== p);
  const children: TreeNode[] = e.links
    .filter((l) => l !== e.all)
    .map((l) =>
      sitePath(l.href) === p ? { name: l.name, current: true } : { name: l.name, href: new URL(l.href, SITE).href },
    );
  return {
    path: p,
    search: '',
    shop: e.shop,
    metaTitle: `${name} for ${SHOP_LABEL[e.shop].toLowerCase()} | Brand`,
    title: name,
    heading: name,
    breadcrumbs,
    back: { name: back.name, href: back.href },
    chips: others.map((l) => ({ name: l.name, href: new URL(l.href, SITE).href })),
    tree: e.all
      ? [
          isAll
            ? { name: tabName, current: true, children }
            : { name: tabName, href: new URL(e.all.href, SITE).href, children },
        ]
      : null,
    quickFilters: QUICK,
    sideFilters: SIDE,
    seo: null,
    linkGroups: savedListings().get(LINKS_FROM[e.shop])?.linkGroups ?? [],
  };
}

export type Summary = Tile &
  Matchable & {
    shop: 'women' | 'men';
    hay: string;
    category: string;
    brandSlug: string;
    sale: boolean;
    video: boolean;
    colour: string;
    sizes: string[];
    amount: number;
  };
let products: Summary[] | null = null;
onContentChange('listings', () => {
  saved = null;
  menu = null;
  linked = null;
  parts = null;
  products = null;
});

function pricePartsOf(price: ProductPageData['price']): PricePart[] {
  if (price.from) return [{ text: 'From', from: true }, { text: price.current }];
  if (price.original)
    return [
      { text: price.current, sale: true },
      { text: ` ${price.original}`, strike: true },
    ];
  return [{ text: price.current }];
}

const CARD_PICTURES = 5;

function savedProducts(): Summary[] {
  if (!products) {
    const dir = path.join(CONTENT, 'products');
    products = namesIn(dir)
      .filter((f) => f.endsWith('.json'))
      .sort()
      .map((f) => {
        const p = read<ProductPageData>(path.join(dir, f));
        const images = p.gallery.filter((g) => g.type === 'image') as { image: string; alt: string }[];
        const first = images[0];
        const brandSlug = p.brand.href ? sitePath(p.brand.href).replace(/\//g, '') : '';
        return {
          slug: p.slug,
          href: `/${p.slug}.html`,
          brand: p.brand.name,
          name: p.name,
          image: first ? { src: first.image, alt: first.alt } : null,
          pictures: images.slice(0, CARD_PICTURES).map((g) => ({ src: g.image, alt: g.alt })),
          inStock: (p.sizes ?? [])
            .filter((z: { available?: boolean }) => z.available !== false)
            .map((z: { label: string }) => z.label),
          flags: p.flags.slice(0, 2),
          price: pricePartsOf(p.price),
          shop: p.shop,
          hay: [p.category?.href ?? '', p.category?.name ?? '', p.name, p.slug].join(' ').toLowerCase(),
          category: p.category?.name ?? '',
          brandSlug,
          sale: Boolean(p.price.original),
          video: p.gallery.some((g) => g.type === 'video'),
          colour: (p.colour ?? '').toLowerCase(),
          sizes: (p.sizes ?? []).map((z: { label: string }) => z.label),
          marks: p.flags,
          details: Object.fromEntries(
            (p.accordions ?? [])
              .flatMap((a) =>
                a.groups.flatMap((g) =>
                  g.rows
                    .flatMap((r) => ('label' in r && r.label && r.value ? [r] : []))
                    .map((r) => [r.label.toLowerCase(), r.value.toLowerCase()] as const),
                ),
              )
              .reverse(),
          ),
          amount: birrIn(p.price.current),
        };
      });
  }
  return products;
}

const birrIn = (text: string) => Number(text.replace(/[^0-9]/g, '')) || 0;

function sellingNow(p: Summary): Summary | null {
  const live = liveItem(p.slug);
  if (!live) return p;
  if (live.status !== 'ACTIVE') return null;
  const amount = live.price.amountMinor / 100;
  const repriced = amount !== p.amount;
  return {
    ...p,
    flags: liveFlags(p.flags, live, repriced).slice(0, 2),
    inStock: live.available ? p.inStock : [],
    ...(repriced && {
      amount,
      sale: live.compareAt !== null,
      price: live.compareAt
        ? [
            { text: formatMoney(live.price), sale: true },
            { text: ` ${formatMoney(live.compareAt)}`, strike: true },
          ]
        : [{ text: formatMoney(live.price) }],
    }),
  };
}

function newSummary({ variant, product }: NewProduct): Summary {
  const own = product.variants.find((v) => v.variantId === variant.variantId);
  const pictures = (own?.images ?? [])
    .slice(0, CARD_PICTURES)
    .map(({ url }) => ({ src: url, alt: `${variant.brand} ${variant.title}` }));
  const category = categoryName(product.categoryId);
  const discount = discountOf(variant);
  const name = `${variant.title} - ${variant.colour}`;
  return {
    slug: variant.slug,
    href: `/${variant.slug}.html`,
    brand: variant.brand,
    name,
    image: pictures[0] ?? null,
    pictures,
    inStock: variant.offers.filter((o) => o.available).map((o) => o.sizeLabel),
    flags: [{ kind: 'OTHER', label: 'New' }, ...(discount ? [{ kind: 'DEAL', label: discount }] : [])],
    price: variant.compareAt
      ? [
          { text: formatMoney(variant.price), sale: true },
          { text: ` ${formatMoney(variant.compareAt)}`, strike: true },
        ]
      : [{ text: formatMoney(variant.price) }],
    shop: product.audience === 'MEN' ? 'men' : 'women',
    hay: [category, name, variant.slug].join(' ').toLowerCase(),
    category,
    brandSlug: variant.brand
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, ''),
    sale: variant.compareAt !== null,
    video: false,
    colour: variant.colour.toLowerCase(),
    sizes: variant.offers.map((o) => o.sizeLabel),
    marks: [],
    details: {},
    amount: variant.price.amountMinor / 100,
  };
}

let selling: { version: string; list: Summary[] } | null = null;
/** Every product on sale now, newest additions last, as listings and collections use them. */
export function allProducts(): Summary[] {
  const version = liveVersion();
  if (!products || selling?.version !== version)
    selling = {
      version,
      list: [...savedProducts().flatMap((p) => sellingNow(p) ?? []), ...addedProducts().map(newSummary)],
    };
  return selling!.list;
}

const terms = new Map<Shop, Map<string, number>>();
function termsOf(shop: Shop): Map<string, number> {
  let out = terms.get(shop);
  if (out) return out;
  out = new Map();
  const add = (t: string, n = 1) => {
    const k = t
      .toLowerCase()
      .replace(/[^a-z0-9&' -]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (k.length > 2 && k.length < 40 && !/^(all|discover|new in|see|shop)\b/.test(k))
      out!.set(k, (out!.get(k) ?? 0) + n);
  };
  const pool = allProducts().filter((p) => shop === 'kids' || p.shop === shop);
  for (const p of pool) {
    add(p.brand);
    if (p.category) add(p.category, 2);
    const parts = p.name.split(' - ');
    if (parts.length > 2) add(parts[1]!);
  }
  for (const [, e] of menuListings()) if (e.shop === shop) add(e.link.name, 3);
  terms.set(shop, out);
  return out;
}

/** Up to ten search terms that start with what's typed (or have a word that does), the most common first. */
export function searchSuggestions(shop: Shop, typed: string): string[] {
  const q = typed.toLowerCase().replace(/\s+/g, ' ').trim();
  if (!q) return [];
  const scored: [string, number][] = [];
  for (const [t, n] of termsOf(shop)) {
    if (t === q) continue;
    if (t.startsWith(q)) scored.push([t, n + 1000]);
    else if (t.includes(' ' + q)) scored.push([t, n]);
  }
  scored.sort((a, b) => b[1] - a[1] || a[0].length - b[0].length || a[0].localeCompare(b[0]));
  return [q, ...scored.map(([t]) => t)]
    .filter((t, i, all) => all.indexOf(t) === i && (i > 0 || termsOf(shop).has(t)))
    .slice(0, 10);
}

const STOP = new Set([
  'women',
  'womens',
  'woman',
  'men',
  'mens',
  'man',
  'kids',
  'kid',
  'children',
  'childrens',
  'all',
  'and',
  'the',
  'for',
  'home',
  'lifestyle',
]);
const MODIFIERS: Record<string, RegExp> = {
  premium: /premium|designer/,
  designer: /premium|designer/,
  streetwear: /streetwear/,
  sports: /sports?|running|training/,
  sport: /sports?|running|training/,
};
const GROUPS: Record<string, RegExp> = {
  accessories:
    /accessor|bag|wallet|sunglass|glasses|jewel|bracelet|earring|necklace|scar(f|ves)|hats?-|caps?\b|belt|watch|gloves/,
};
export const stem = (t: string) =>
  t
    .replace(/(ies)$/, 'y')
    .replace(/(sses|shes|ches|xes)$/, (m) => m.slice(0, -2))
    .replace(/s$/, '');

export const narrow = (pool: Summary[], keep: (p: Summary) => boolean) => {
  const next = pool.filter(keep);
  return next.length ? next : pool;
};

function hasWordsOf(q: string): (p: Summary) => boolean {
  const words = q
    .toLowerCase()
    .split(/\s+/)
    .map(stem)
    .filter((w) => w.length > 2);
  return (p) => words.every((w) => `${p.hay} ${p.brandSlug} ${p.brand.toLowerCase()}`.includes(w));
}

function ofExploreBrand(pool: Summary[], segment: string): Summary[] {
  const brand = segment.replace(/-(women|men|kids)$/, '');
  const own = pool.filter((p) => p.brandSlug === brand);
  return own.length ? own : narrow(pool, (p) => p.brandSlug.split('-')[0] === brand.split('-')[0]);
}

const isSaleToken = (t: string) => t === 'sale' || t === 'outlet';
function ofCategory(products: Summary[], tokens: string[]): Summary[] {
  let pool = products;
  if (tokens.some(isSaleToken)) pool = narrow(pool, (p) => p.sale);
  for (const t of tokens) if (MODIFIERS[t]) pool = narrow(pool, (p) => MODIFIERS[t]!.test(p.hay));
  const specific = tokens.filter((t) => !MODIFIERS[t] && !isSaleToken(t) && t !== 'new' && t !== 'in');
  for (const t of specific.reverse()) {
    const s = stem(t);
    if (s.length < 3) continue;
    const next = pool.filter((p) => (GROUPS[t] ? GROUPS[t].test(p.hay) : p.hay.includes(s)));
    if (next.length) return next;
  }
  return pool;
}

function pick(info: ListingInfo): Summary[] {
  const segs = info.path.split('/').filter(Boolean);
  const [catSeg = '', brandSeg] = segs[0] === 'all' ? ['', segs[1]] : segs;
  const catalogue = catalogueBrand(info.path);
  let pool = allProducts();
  const allShops = info.breadcrumbs[0]?.name === 'All' || catalogue !== null;
  if (info.shop !== 'kids' && !allShops) pool = pool.filter((p) => p.shop === info.shop);
  const q = new URLSearchParams(info.search).get('q');
  if (q) pool = narrow(pool, hasWordsOf(q));
  if (segs[0] === 'explore' && brandSeg) return ofExploreBrand(pool, brandSeg);
  if (catalogue) return narrow(pool, (p) => catalogue.products.includes(p));
  const brandOnly = !brandSeg && pool.some((p) => p.brandSlug === catSeg);
  const brands = (brandSeg ?? catSeg).split('.');
  if (brandSeg || brandOnly) pool = narrow(pool, (p) => brands.includes(p.brandSlug));
  if (brandOnly) return pool;
  return ofCategory(
    pool,
    catSeg.split('-').filter((t) => t && !STOP.has(t)),
  );
}

function savedWithin(p: string, search: string): ListingInfo | null {
  const q = new URLSearchParams(search);
  let best: ListingInfo | null = null;
  let bestSize = -1;
  for (const l of savedListings().values()) {
    if (l.path !== p) continue;
    const own = new URLSearchParams(l.search ?? '');
    const size = [...own.keys()].length;
    if (size > bestSize && [...own].every(([k, v]) => q.get(k) === v)) {
      best = l;
      bestSize = size;
    }
  }
  return best;
}

/** Our products narrowed to what's chosen (lib/data/facet-match.ts), then put in the chosen order. */
export function applyFilters<T extends Summary>(pool: T[], sel: Selection, facets: Facet[]): T[] {
  let out = matching(pool, sel, facets);
  if (sel.sort === 'PRICE_ASC') out = [...out].sort((a, b) => a.amount - b.amount);
  else if (sel.sort === 'PRICE_DESC') out = [...out].sort((a, b) => b.amount - a.amount);
  else if (sel.sort === 'SALE') out = [...out].sort((a, b) => Number(b.sale) - Number(a.sale));
  else if (sel.sort === 'NEW_IN') out = [...out].reverse();
  return out;
}

const SEARCH_CHIPS: Record<Shop, [string, string][]> = {
  women: [
    ['Clothing', '/womens-clothing/'],
    ['Sport', '/sports-womens/'],
    ['Designer', '/premium-womens/'],
    ['Streetwear', '/streetwear-womens/'],
    ['Sale', '/womens-sale/'],
  ],
  men: [
    ['Clothing', '/mens-clothing/'],
    ['Sport', '/sports-mens/'],
    ['Designer', '/premium-mens/'],
    ['Streetwear', '/streetwear-mens/'],
    ['Sale', '/mens-sale/'],
  ],
  kids: [
    ['Clothing', '/kids-clothing/'],
    ['Shoes', '/kids-shoes/'],
    ['Sale', '/kids-sale/'],
  ],
};
type Area = [name: string, path: string, has: (p: Summary) => boolean];
const SHOES = /shoe|trainer|sneaker|boot|sandal|pump|loafer|slipper|mule|heel|ballet/;
const isShoe = (p: Summary) => SHOES.test(p.hay);
const isAccessory = (p: Summary) => GROUPS.accessories!.test(p.hay) && !isShoe(p);
const isClothing = (p: Summary) => !isShoe(p) && !isAccessory(p) && !/home-lifestyle|cushion|linen|candle/.test(p.hay);
const never = () => false;
const SEARCH_AREAS: Record<Shop, Area[]> = {
  women: [
    ['Clothing', '/womens-clothing/', isClothing],
    ['Shoes', '/womens-shoes/', isShoe],
    ['Sport', '/sports-womens/', (p) => MODIFIERS.sport!.test(p.hay)],
    ['Accessories', '/bags-accessories-womens/', isAccessory],
    ['Designer', '/premium-womens/', (p) => MODIFIERS.premium!.test(p.hay)],
    ['Beauty accessoires', '/beauty-women-accessories/', never],
    ['Streetwear', '/streetwear-womens/', (p) => MODIFIERS.streetwear!.test(p.hay)],
    ['Sale', '/womens-sale/', (p) => p.sale],
    ['Home & Lifestyle', '/home-lifestyle/', (p) => /home-lifestyle|cushion|linen|candle/.test(p.hay)],
    ['Digital gift cards', '/digital-gift-cards/', never],
  ],
  men: [
    ['Clothing', '/mens-clothing/', isClothing],
    ['Shoes', '/mens-shoes/', isShoe],
    ['Sport', '/sports-mens/', (p) => MODIFIERS.sport!.test(p.hay)],
    ['Accessories', '/bags-accessories-mens/', isAccessory],
    ['Designer', '/premium-mens/', (p) => MODIFIERS.premium!.test(p.hay)],
    ['Care', '/mens-care/', never],
    ['Streetwear', '/streetwear-mens/', (p) => MODIFIERS.streetwear!.test(p.hay)],
    ['Sale', '/mens-sale/', (p) => p.sale],
    ['Home & Lifestyle', '/mens-home-lifestyle/', (p) => /home-lifestyle|cushion|linen|candle/.test(p.hay)],
    ['Digital gift cards', '/digital-gift-cards/', never],
  ],
  kids: [
    ['Clothing', '/childrens-clothing/', isClothing],
    ['Shoes', '/childrens-shoes/', isShoe],
    ['Sport', '/sports-kids/', (p) => MODIFIERS.sport!.test(p.hay)],
    ['Accessories & Toys', '/bags-accessories-childrens/', isAccessory],
    ['Designer', '/premium-kids/', (p) => MODIFIERS.premium!.test(p.hay)],
    ['Sale', '/childrens-sale/', (p) => p.sale],
    ['Home & Lifestyle', '/kids-home-lifestyle/', (p) => /home-lifestyle|cushion|linen|candle/.test(p.hay)],
    ['Digital gift cards', '/digital-gift-cards/', never],
  ],
};

const SEARCH_AREA: Record<Shop, string> = {
  women: 'Women’s shoes, fashion & accessories',
  men: 'Menswear',
  kids: 'Kidswear',
};

function searchTree(shop: Shop, q: string, enc: string): TreeNode[] {
  const asked = hasWordsOf(q);
  const found = allProducts().filter((p) => (shop === 'kids' || p.shop === shop) && asked(p));
  return SEARCH_AREAS[shop].map(([name, path, has]) =>
    found.some(has) && hasListing(path) ? { name, href: path + enc } : { name, disabled: true },
  );
}

function withoutQuery(own: string): string {
  const params = new URLSearchParams(own);
  params.delete('q');
  return listingQuery(params);
}

function brandNamed(q: string, shop: Shop): string | null {
  const wanted = q
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  const hit = allProducts().find(
    (p) =>
      (shop === 'kids' || p.shop === shop) &&
      [
        p.brand
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, ' ')
          .trim(),
        p.brandSlug.replace(/-/g, ' '),
      ].includes(wanted),
  );
  return hit?.brandSlug ?? null;
}

function shopBrandPage(info: ListingInfo): ListingInfo | null {
  const segs = info.path.split('/').filter(Boolean);
  const shop =
    segs.length === 2 ? (Object.keys(SHOP_PATH) as Shop[]).find((s) => SHOP_PATH[s] === `/${segs[0]}/`) : undefined;
  if (!shop) return null;
  const name = allProducts().find((x) => x.brandSlug === segs[1])?.brand;
  if (!name) return null;
  const title = `${name} ${SEARCH_AREA[shop]}`;
  return {
    ...info,
    shop,
    title,
    heading: title,
    breadcrumbs: [{ name: SHOP_LABEL[shop], href: SITE + info.path }],
    back: null,
    tree: SEARCH_AREAS[shop].map(([area, path, has]) => {
      const href = `${path}${segs[1]}/`;
      return has !== never && hasListing(href) ? { name: area, href: SITE + href } : { name: area, disabled: true };
    }),
  };
}

function withBorrowedTree(info: ListingInfo): ListingInfo {
  const brandPage = shopBrandPage(info);
  if (brandPage) return brandPage;
  const here = info.breadcrumbs.at(-1)?.name ?? info.title;
  for (let i = info.breadcrumbs.length - 2; i >= -1; i--) {
    const path = i >= 0 ? sitePath(info.breadcrumbs[i]!.href) : SHOP_PATH[info.shop];
    if (path === info.path) continue;
    const parent =
      savedListings().get(path) ?? fromSavedTree(path) ?? (path === SHOP_PATH[info.shop] ? shopTop(path) : null);
    const tree = parent?.tree && settleTree(parent.tree, parent.breadcrumbs.at(-1)?.name);
    if (!tree?.length) continue;
    let placed = false;
    const open = (nodes: TreeNode[]): TreeNode[] =>
      nodes.map((n) => {
        if (n.children?.some((c) => c.current)) return { ...n, children: open(n.children) };
        if (!n.current || placed) return n;
        placed = true;
        const { current: _current, ...link } = n;
        return { ...link, href: SITE + path, children: [{ name: here, current: true }, ...(n.children ?? [])] };
      });
    const opened = open(tree);
    return { ...info, tree: placed ? opened : [{ name: here, current: true }, ...opened] };
  }
  return info;
}

function brandInEffect(p: string, sel: Selection, facets: Facet[]): { name: string; href: string } | null {
  const chosen = sel.values.brands ?? [];
  const f = facets.find((x) => x.key === 'brands');
  if (chosen.length === 1 && f?.type === 'discrete') {
    const o = f.options.find((x) => x.key === chosen[0]);
    if (o) return { name: o.label, href: `/${o.uriKey}/` };
  }
  if (chosen.length > 1) return null;
  const segs = p.split('/').filter(Boolean);
  const last = segs.at(-1);
  if (!last || segs.length > 2) return null;
  const name = allProducts().find((x) => x.brandSlug === last)?.brand ?? catalogueBrand(p)?.name;
  return name ? { name, href: `/${last}/` } : null;
}

function withSearch(href: string, q: string): string {
  const u = new URL(href, SITE);
  u.searchParams.set('q', q);
  return (href.startsWith('http') ? u.origin : '') + u.pathname + u.search;
}

function treeWithSearch(tree: TreeNode[], q: string): TreeNode[] {
  return tree.map((n) => ({
    ...n,
    ...(n.href ? { href: withSearch(n.href, q) } : {}),
    ...(n.children ? { children: treeWithSearch(n.children, q) } : {}),
  }));
}

function searchOf(info: ListingInfo, q: string, search: string): ListingInfo {
  const term = q.charAt(0).toUpperCase() + q.slice(1);
  const enc = `?q=${encodeURIComponent(q).replace(/%20/g, '+')}`;
  const root = info.path === SHOP_PATH[info.shop];
  return {
    ...info,
    search: listingQuery(search),
    query: q,
    title: term,
    heading: q,
    metaTitle: `${term} in ${root ? SEARCH_AREA[info.shop] : info.title} online at Brand`,
    breadcrumbs: root
      ? [{ name: SHOP_LABEL[info.shop], href: info.path + enc }]
      : info.breadcrumbs.map((c) => ({ ...c, href: withSearch(c.href, q) })),
    chips: root ? SEARCH_CHIPS[info.shop].map(([name, href]) => ({ name, href: href + enc })) : info.chips,
    tree: root ? searchTree(info.shop, q, enc) : info.tree && treeWithSearch(info.tree, q),
    seo: null,
  };
}

function settleTree(tree: TreeNode[] | null, here: string | undefined): TreeNode[] | null {
  const settle = (nodes: TreeNode[]): TreeNode[] =>
    nodes.map((n) => {
      if (n.children) return { ...n, children: settle(n.children) };
      if (n.current && n.name !== here) return { name: n.name, disabled: true };
      return n;
    });
  return tree && settle(tree);
}

let filterKeys: Set<string> | null = null;
function isFilterKey(k: string): boolean {
  if (!filterKeys) {
    const facets = [...savedListings().values()].flatMap((l) => l.facets ?? []);
    filterKeys = new Set(['order', 'dir', ...facets.flatMap(queryKeysOf)]);
  }
  return filterKeys.has(k);
}

function splitQuery(search: string): { own: string; filters: URLSearchParams } {
  const own = new URLSearchParams();
  const filters = new URLSearchParams();
  for (const [k, v] of new URLSearchParams(search)) if (k !== 'p') (isFilterKey(k) ? filters : own).append(k, v);
  return { own: listingQuery(own), filters };
}

function carryFilters(info: ListingInfo, carried: string): ListingInfo {
  if (!carried) return info;
  const [segment, query = ''] = carried.split('?');
  const carry = (href: string) => {
    const u = new URL(href, SITE);
    const path = u.pathname.endsWith('/') ? u.pathname : `${u.pathname}/`;
    const q = [u.search.slice(1), query].filter(Boolean).join('&');
    const out = `${path}${segment}${q ? `?${q}` : ''}`;
    return href.startsWith('/') ? out : u.origin + out;
  };
  const tree = (nodes: TreeNode[]): TreeNode[] =>
    nodes.map((n) => ({
      ...n,
      ...(n.href ? { href: carry(n.href) } : {}),
      ...(n.children ? { children: tree(n.children) } : {}),
    }));
  return {
    ...info,
    breadcrumbs: info.breadcrumbs.map((b) => (b.href ? { ...b, href: carry(b.href) } : b)),
    ...(info.back?.href ? { back: { ...info.back, href: carry(info.back.href) } } : {}),
    tree: info.tree && tree(info.tree),
  };
}

function infoAt(p: string, own: string, search = own): ListingInfo | null {
  return (
    savedListings().get(p + own) ??
    savedWithin(p, search) ??
    (own ? null : shopTop(p)) ??
    (menuListings().has(p) ? fromMenu(p, menuListings().get(p)!) : null) ??
    (isLinked(p, own) ? (!own && fromSavedTree(p)) || fromAddress(p, own) : null)
  );
}

const facetsOf = (info: ListingInfo): Facet[] =>
  info.facets?.length ? info.facets : (savedListings().get(LINKS_FROM[info.shop])?.facets ?? []);

function filterPathOf(p: string, own: string): { base: string; segment: string; info: ListingInfo } | null {
  const m = p.match(/^(\/.+\/)([^/]+)\/$/);
  if (!m) return null;
  const info = infoAt(m[1]!, own);
  return info && readSegment(m[2]!, facetsOf(info)) ? { base: m[1]!, segment: m[2]!, info } : null;
}

function resolve(p: string, own: string, search: string): { info: ListingInfo; path: string; segment: string } | null {
  const strong =
    savedListings().get(p + own) ??
    savedWithin(p, search) ??
    (own ? null : shopTop(p)) ??
    (menuListings().has(p) ? fromMenu(p, menuListings().get(p)!) : null);
  if (strong) return { info: strong, path: p, segment: '' };
  const filtered = filterPathOf(p, own);
  if (filtered) return { info: filtered.info, path: filtered.base, segment: filtered.segment };
  const made = isLinked(p, own) ? (!own && fromSavedTree(p)) || fromAddress(p, own) : null;
  return made ? { info: made, path: p, segment: '' } : null;
}

function greyEmpty(tree: TreeNode[], sel: Selection, facets: Facet[]): TreeNode[] {
  const has = (href: string) => {
    const u = new URL(href, SITE);
    const info = infoAt(u.pathname, splitQuery(u.search).own);
    return !info || matching(pick(info), sel, facets).length > 0;
  };
  const walk = (nodes: TreeNode[]): TreeNode[] =>
    nodes.map((n) => {
      const children = n.children && walk(n.children);
      if (n.href && !n.current && !has(n.href))
        return { name: n.name, disabled: true, ...(children ? { children } : {}) };
      return children ? { ...n, children } : n;
    });
  return walk(tree);
}

function titleWith(title: string, sel: Selection, facets: Facet[]): string {
  const only = (key: string) => {
    const f = facets.find((x) => x.key === key);
    const keys = sel.values[key] ?? [];
    return f?.type === 'discrete' && keys.length === 1 ? f.options.find((o) => o.key === keys[0]) : undefined;
  };
  const singles = facets.filter(
    (f) => f.type === 'discrete' && !['brands', 'colors', 'sizes'].includes(f.key) && sel.values[f.key]?.length === 1,
  );
  const extra = singles.length === 1 ? only(singles[0]!.key) : undefined;
  const size = only('sizes');
  const colour = only('colors');
  const inside =
    colour && title.startsWith('Women’s ') ? title.replace('Women’s ', `Women’s ${colour.label.toLowerCase()} `) : null;
  return (
    [only('brands')?.label, inside ? null : colour?.label, inside ?? title].filter(Boolean).join(' ') +
    (size ? ` Size ${size.label}` : '') +
    (extra ? ` - ${extra.label}` : '')
  );
}

function brandTopTitle(path: string, sel: Selection, facets: Facet[]): string | null {
  const top = TOP_SAVED[path];
  const brands = sel.values.brands ?? [];
  const f = facets.find((x) => x.key === 'brands');
  if (!top || brands.length !== 1 || f?.type !== 'discrete') return null;
  const brand = f.options.find((o) => o.key === brands[0])?.label;
  const colours = sel.values.colors ?? [];
  const c = facets.find((x) => x.key === 'colors');
  const colour =
    colours.length === 1 && c?.type === 'discrete' ? c.options.find((o) => o.key === colours[0])?.uriKey : undefined;
  return [colour && colour.charAt(0).toUpperCase() + colour.slice(1), brand, top.metaTitle].filter(Boolean).join(' ');
}

const SHOP_TOP: Record<Shop, string> = { women: '/women/', men: '/men/', kids: '/kids/' };

const TOP_SAVED: Record<string, { from: string; metaTitle: string }> = {
  '/women/': { from: '/women/?price_to=10350', metaTitle: 'Women’s Shoes, Fashion & Accessories - Brand' },
  '/men/': { from: '/men/?price_to=10350', metaTitle: "Men's Shoes, Fashion & Accessories - Brand" },
  '/kids/': { from: '/kids/?order=activation_date', metaTitle: "Kids' Shoes, Fashion & Accessories - Brand" },
};
function shopTop(p: string): ListingInfo | null {
  const top = TOP_SAVED[p];
  const saved = top && savedListings().get(top.from);
  if (!saved) return null;
  const drop = [...new URLSearchParams(saved.search).keys()];
  const bare = (href: string) => {
    const u = new URL(href, SITE);
    for (const k of drop) u.searchParams.delete(k);
    const out = u.pathname + (u.search ? decodeURIComponent(u.search) : '');
    return href.startsWith('/') ? out : u.origin + out;
  };
  const tree = (nodes: TreeNode[]): TreeNode[] =>
    nodes.map((n) => ({
      ...n,
      ...(n.href ? { href: bare(n.href) } : {}),
      ...(n.children ? { children: tree(n.children) } : {}),
    }));
  return {
    ...saved,
    search: '',
    metaTitle: top.metaTitle,
    breadcrumbs: saved.breadcrumbs.map((c) => (c.href ? { ...c, href: bare(c.href) } : c)),
    tree: saved.tree && tree(saved.tree),
  };
}

function movedTo(path: string, shop: Shop, sel: Selection, facets: Facet[]): string | undefined {
  const top = SHOP_TOP[shop];
  const brands = sel.values.brands ?? [];
  const brandOnly: Selection = { ...EMPTY, values: { brands } };
  const target = brands.length ? selectionHref(top, '', brandOnly, facets) : selectionHref(top, '', sel, facets);
  return path === top && (!brands.length || selectionHref(top, '', sel, facets) === target) ? undefined : target;
}

function named(info: ListingInfo, path: string, chosen: { name: string; href: string } | null): ListingInfo {
  const shop = { name: SHOP_LABEL[info.shop], href: SITE + SHOP_PATH[info.shop] };
  if (info.query)
    return info.breadcrumbs.length === 1
      ? { ...info, breadcrumbs: [shop, { name: `‘${info.query}’`, href: info.breadcrumbs[0]!.href }] }
      : info;
  if (!chosen) return info;
  const brand = chosen.name;
  const short = info.title
    .replace(/\bWomen[’']s (?:(.+?) )?shoes, fashion & accessories/i, '$1')
    .replace(/\b(?:Menswear|Kidswear|Catalogue)\b/, '')
    .replace(/ {2,}/g, ' ')
    .trim();
  if (short === info.title || !short.toLowerCase().includes(brand.toLowerCase())) return info;
  const all = !info.breadcrumbs.length;
  const page = path.endsWith(chosen.href) ? path : path + chosen.href.slice(1);
  const above = all ? { name: 'Brands', href: `${SITE}/brands/` } : shop;
  return {
    ...info,
    title: short.charAt(0) === brand.charAt(0) ? short : short.charAt(0).toUpperCase() + short.slice(1),
    breadcrumbs: [above, { name: brand, href: SITE + page }],
    back: above,
    brandPage: page,
  };
}

type Place = { info: ListingInfo; path: string; segment: string };

const searchedFor = (search: string) => new URLSearchParams(search).get('q')?.trim();

function withSearchFor(info: ListingInfo, search: string): ListingInfo {
  const q = searchedFor(search);
  return q && !new URLSearchParams(info.search).get('q') ? searchOf(info, q, search) : info;
}

function searchedBrandPage(p: string, shop: Shop, search: string): string | null {
  const q = searchedFor(search);
  const brand = q && p === SHOP_PATH[shop] ? brandNamed(q, shop) : null;
  return brand && `${SHOP_PATH[shop]}${brand}/`;
}

const movedListing = (info: ListingInfo, href: string, moved: string): Listing => ({
  ...info,
  href,
  moved,
  tiles: [],
  total: 0,
  page: 1,
  pages: 1,
  facets: [],
  selection: EMPTY,
});

function withChoice(info: ListingInfo, path: string, selection: Selection, facets: Facet[]): ListingInfo {
  const carried = selectionHref('', '', selection, facets);
  if (!anyChosen(selection)) return carryFilters(info, carried);
  const title = titleWith(info.title, selection, facets);
  const chosen = {
    ...info,
    title,
    metaTitle:
      brandTopTitle(path, selection, facets) ?? `${title.charAt(0).toUpperCase()}${title.slice(1)} online at Brand`,
    tree: info.tree && greyEmpty(info.tree, selection, facets),
  };
  return carryFilters(chosen, carried);
}

function withBrand(info: ListingInfo, path: string, brand: { name: string; href: string } | null): ListingInfo {
  const inTitle = !info.query && brand && info.title.toLowerCase().startsWith(`${brand.name.toLowerCase()} `);
  return named(inTitle ? { ...info, titleBrand: brand } : info, path, brand);
}

const tileOf = ({ slug, href, brand, name, image, pictures, inStock, flags, price }: Summary): Tile => ({
  slug,
  href,
  brand,
  name,
  image,
  pictures,
  inStock,
  flags,
  price,
});

function placeOf(p: string, own: string, search: string): Place | null {
  return resolve(p, withoutQuery(own), search) ?? resolve(p, own, search);
}

function withTree(info: ListingInfo): ListingInfo {
  const settled = { ...info, tree: settleTree(info.tree, info.breadcrumbs.at(-1)?.name) };
  return settled.tree?.length ? settled : withBorrowedTree(settled);
}

function readListing(p: string, page = 1, search = ''): Listing | null {
  const { own } = splitQuery(search);
  const exact = savedListings().get(p + listingQuery(search)) ?? null;
  const at = exact ? { info: exact, path: p, segment: '' } : placeOf(p, own, search);
  if (!at) return null;
  let info = withTree(at.info);
  const brandPage = exact ? null : searchedBrandPage(p, at.info.shop, search);
  if (brandPage) return movedListing(info, p, brandPage);
  info = withSearchFor(info, search);
  const facets = facetsOf(info);
  const selection = facets.length ? readSelection(search, facets, at.segment) : EMPTY;
  const pool = pick(info);
  const found = applyFilters(pool, selection, facets);
  const pages = Math.max(1, Math.ceil(found.length / PAGE_SIZE));
  if (!Number.isInteger(page) || page < 1 || page > pages) return null;
  if (!exact) info = withChoice(info, at.path, selection, facets);
  const nothing = !found.length && anyChosen(selection);
  const moved = nothing && !exact && !own ? movedTo(at.path, info.shop, selection, facets) : undefined;
  return {
    ...withBrand(info, at.path, brandInEffect(at.path, selection, facets)),
    path: at.path,
    href: exact ? p + listingQuery(search) : selectionHref(at.path, own, selection, facets),
    ...(moved && { moved }),
    tiles: found.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map(tileOf),
    total: found.length,
    page,
    pages,
    facets: offered(pool, selection, facets),
    selection,
    ...(nothing && { empty: { reset: at.path + own, others: pool.slice(0, 8).map(tileOf) } }),
  };
}

/** readListing, read once per request (React cache). */
export const getListing = cache(readListing);
