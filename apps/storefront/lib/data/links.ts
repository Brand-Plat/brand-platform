import 'server-only';
import { boardId, hasBoard } from '@/lib/data/boards';
import { collectionId, hasCollection } from '@/lib/data/collections';
import { onContentChange } from '@/lib/data/content-reload';
import { exploreName, hasExplore } from '@/lib/data/explore';
import { hasLanding } from '@/lib/data/landing';
import { hasListing } from '@/lib/data/listings';
import { withLive } from '@/lib/data/live';
import { lookHref } from '@/lib/data/looks';
import { hasRelease, releaseIndex } from '@/lib/data/releases';
import { hasSavedPage, savedPagePaths } from '@/lib/data/saved-pages';
import { namesIn, seedPath } from '@/lib/data/seed';
import { similarItemsHref } from '@/lib/utils/paths';
import gone from '@/seed/gone.json';

const SITE = 'https://www.brand.example';
const SAME_PAGE: Record<string, string> = {
  '/returns/articles/': '/returns/',
  '/boards/owned/': '/wardrobe/lists/owned/',
  '/wardrobe/': '/myprofile/',
  '/wishlist/': '/myprofile/',
  '/faq/return-policy-and-conditions.html': '/faq/Returns-and-Refunds/what-is-your-return-policy.html',
  '/your-sizes/orders/': '/myaccount/orders',
  '/your-turn/': '/brands/',
};
const HOMES: Record<string, string> = {
  '/': '/women-home',
  '/women/': '/women-home',
  '/men/': '/men-home',
  '/kids/': '/kids-home',
  '/women-home': '/women-home',
  '/men-home': '/men-home',
  '/kids-home': '/kids-home',
  '/women-home/': '/women-home',
  '/men-home/': '/men-home',
  '/kids-home/': '/kids-home',
};

function ownAddress(href: string): URL | null {
  let u: URL;
  try {
    u = new URL(href, SITE);
  } catch {
    return null;
  }
  // Our own pages are linked as http:// and without "www." too.
  if (u.origin === SITE) return u;
  if (!/^https?:$/.test(u.protocol) || !/^(www\.)?brand\.example$/.test(u.hostname)) return null;
  return new URL(u.pathname + u.search + u.hash, SITE);
}

const closed = (pathname: string) => (pathname.endsWith('.html') ? pathname : pathname.replace(/\/?$/, '/'));
const onlyTracking = (u: URL) => [...u.searchParams.keys()].every((k) => k.startsWith('_') || k === 'lang');

function fixedRoute(u: URL): string | null {
  const same = SAME_PAGE[closed(u.pathname)];
  if (same) return same + u.search;
  const home = HOMES[u.pathname];
  if (home && (onlyTracking(u) || /-home\/?$/.test(u.pathname))) return home;
  const look = u.pathname.match(/^\/(get-the-look-(?:women|men))\/?$/);
  if (look) return `/${look[1]}${u.search}`;
  if (/^\/login\/?$/.test(u.pathname)) return `/login${u.search}`;
  if (/^\/cart\/?$/.test(u.pathname)) return '/cart/';
  const account = u.pathname.match(/^\/myaccount(\/(?:orders|returns))?\/?$/);
  if (account) return `/myaccount${account[1] ?? ''}`;
  if (/^\/(faq|p|brand-terms|brand-privacy-policy|legal-notice|accessibility-statement)(\/|$)/.test(u.pathname))
    return `${/\.html$/.test(u.pathname) ? u.pathname : u.pathname.replace(/\/?$/, '/')}${u.hash}`;
  return null;
}

function listingRoute(page: string, search: string): string | null {
  if (hasListing(page, search)) return page + search;
  const sized = page.match(/^(\/[a-z0-9-]+\/(?:[a-z0-9.-]+\/)?)__size-[^/]+\/$/);
  if (sized && hasListing(sized[1]!, '')) return sized[1]!;
  const colour = page.match(/^(\/[a-z0-9-]+\/)(?:([a-z0-9.-]+))?_([a-z-]+)\/$/);
  if (!colour) return null;
  const base = colour[1] + (colour[2] ? `${colour[2]}/` : '');
  const q = new URLSearchParams(search);
  q.set('color', colour[3]!);
  return hasListing(base, `?${q}`) ? `${base}?${q}` : null;
}

function contentRoute(u: URL): string | null {
  const page = /\/$|\.[a-z]+$/i.test(u.pathname) ? u.pathname : `${u.pathname}/`;
  if (onlyTracking(u) && (hasLanding(page) || hasSavedPage(page))) return page;
  const listing = listingRoute(page, u.search);
  if (listing) return listing;
  const collection = collectionId(u.href);
  if (collection && hasCollection(collection)) return `/collections/${collection}/${u.search}`;
  const board = boardId(u.href);
  if (board && hasBoard(board)) return `/boards/${board}/${u.search}`;
  const release = u.pathname.match(/^\/releases\/([\w-]+)\/?$/);
  if (release && hasRelease(release[1]!)) return `/releases/${release[1]}/`;
  const brand = exploreName(u.href);
  return brand && hasExplore(brand) ? `/explore/${brand}/` : null;
}

function lookOrStandIn(u: URL): string {
  const out = lookHref(u.href);
  return out.startsWith(SITE) ? (standIn(new URL(out).pathname) ?? out) : out;
}

export function siteHref(href: string): string {
  let u = ownAddress(href);
  if (!u) return href;
  const inner = u.pathname.match(/^\/(https?:\/\/?.*)$/);
  if (inner) return siteHref(inner[1]!.replace(/^(https?:)\/(?!\/)/, '$1//') + u.search + u.hash);
  if (/\/\/+/.test(u.pathname)) u = new URL(u.pathname.replace(/\/{2,}/g, '/') + u.search + u.hash, SITE);
  const moved = (gone.moved as Record<string, string>)[closed(u.pathname)];
  if (moved) return siteHref(moved);
  return fixedRoute(u) ?? contentRoute(u) ?? lookOrStandIn(u);
}

let products: string[] | null = null;
const savedProducts = () =>
  (products ??= namesIn(seedPath('products'))
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.slice(0, -5))
    .sort());
const skuOf = (slug: string) => slug.match(/-([a-z0-9]{9}-[a-z0-9]{3})$/)?.[1]?.toUpperCase() ?? null;

function steadyPick<T>(list: T[], key: string): T | null {
  if (!list.length) return null;
  let h = 0;
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return list[h % list.length]!;
}

/** A saved product standing in for an unsaved product's address. */
export function standInProduct(pathname: string): string | null {
  const slug = steadyPick(savedProducts(), pathname);
  return slug ? `/${slug}.html` : null;
}

function standInReco(pathname: string, code: string): string | null {
  const wanted = code.toUpperCase();
  const own = savedProducts().some((s) => skuOf(s) === wanted);
  const sku = own ? wanted : skuOf(steadyPick(savedProducts(), pathname) ?? '');
  return sku ? similarItemsHref(sku) : null;
}

function standInRelease(pathname: string): string | null {
  const releases = Object.keys(releaseIndex())
    .filter((k) => !/not-found/.test(k))
    .sort();
  const id = steadyPick(releases, pathname);
  return id ? `/releases/${id}/` : null;
}

const standInPage = (pathname: string, isKind: (page: string) => boolean) =>
  steadyPick(savedPagePaths().filter(isKind), pathname);

function standInSaved(pathname: string, saved: string[], before: string, after = ''): string | null {
  const id = steadyPick(saved, pathname);
  return id ? before + id + after : null;
}

const STAND_INS: [kind: RegExp, standIn: (pathname: string, part: string) => string | null][] = [
  [/^\/[\w-]+\.html$/, standInProduct],
  [/^\/reco-catalog\/self\/[A-Za-z0-9+=%-]+\/?$/, (pathname) => pathname],
  [/^\/reco-catalog\/([A-Za-z0-9-]+)\//, standInReco],
  [/^\/explore\/([a-z0-9-]+?)-(?:women|men|kids)\/?$/, (_, name) => (hasExplore(name) ? `/explore/${name}/` : null)],
  [/^\/stories\/[0-9a-f]{16}\/?$/, (p) => standInPage(p, (page) => /^\/stories\/[0-9a-f]{16}\/$/.test(page))],
  [/^\/releases\/[\w-]+\/?$/, standInRelease],
  [/^\/outfits\/[\w-]+\/?$/, (p) => standInSaved(p, savedIds('looks/outfits'), '/outfits/')],
  [/^\/creator\/[0-9a-f-]{36}\/?$/, (p) => standInSaved(p, savedIds('creators'), '/creator/')],
  [/^\/giftvouchers\/[\w-]+\.html$/, (p) => standInPage(p, (page) => page.startsWith('/giftvouchers/'))],
  [/^\/(?:your-boards|boards)\/[\w-]+\/?$/, (p) => standInSaved(p, savedIds('boards'), '/boards/', '/')],
  [/^\/collections\/[\w-]+\/?$/, (p) => standInSaved(p, savedCollections(), '/collections/', '/')],
];

function standIn(pathname: string): string | null {
  for (const [kind, standInFor] of STAND_INS) {
    const found = pathname.match(kind);
    if (found) return standInFor(pathname, found[1] ?? '');
  }
  return null;
}

const ids = new Map<string, string[]>();
function savedIds(dir: string): string[] {
  let list = ids.get(dir);
  if (!list) {
    try {
      list = namesIn(seedPath(...dir.split('/')))
        .filter((f) => f.endsWith('.json'))
        .map((f) => f.slice(0, -5))
        .sort();
    } catch {
      list = [];
    }
    ids.set(dir, list);
  }
  return list;
}

let collectionIds: string[] | null = null;
onContentChange('links', () => {
  products = null;
  collectionIds = null;
});
function savedCollections(): string[] {
  try {
    collectionIds ??= namesIn(seedPath('collections'))
      .filter((f) => f.endsWith('.json'))
      .map((f) => f.slice(0, -5))
      .sort();
  } catch {
    collectionIds = [];
  }
  return collectionIds;
}

const localized = new WeakMap<object, unknown>();

/** A copy of some content (a menu…) with every `href` pointing where siteHref says, and its products at today's prices; worked out once per object. */
export function withSiteHrefs<T extends object>(data: T): T {
  const done = localized.get(data);
  if (done) return withLive(done as T);
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object')
      return Object.fromEntries(
        Object.entries(v).map(([k, x]) => [
          k,
          (k === 'href' || k === 'link') && typeof x === 'string' ? siteHref(x) : walk(x),
        ]),
      );
    return v;
  };
  const out = walk(data) as T;
  localized.set(data, out as object);
  return withLive(out);
}

/** A page's link lists ("More links" sections) with every link pointing where siteHref says. */
export function localSections<S extends { more: { href: string } | null; links: { link: string }[] }>(
  sections: S[],
): S[] {
  return sections.map((s) => ({
    ...s,
    more: s.more && { ...s.more, href: siteHref(s.more.href) },
    links: s.links.map((l) => ({ ...l, link: siteHref(l.link) })),
  }));
}

/** Whether one of our addresses (what siteHref gives) is a category page: a listing, not a landing or saved page at such an address. */
export function isCategory(href: string): boolean {
  if (!/^\/(?!\/)/.test(href)) return false;
  const u = new URL(href, SITE);
  if (u.hash || /\.[a-z]+$/i.test(u.pathname)) return false;
  const page = u.pathname.replace(/\/?$/, '/');
  const first = page.split('/')[1];
  if (OTHER_ROUTES.has(first!) || HOMES[page] || hasLanding(page) || hasSavedPage(page)) return false;
  return hasListing(page, u.search);
}
const OTHER_ROUTES = new Set([
  '',
  'women-home',
  'men-home',
  'kids-home',
  'get-the-look-women',
  'get-the-look-men',
  'boards',
  'collections',
  'creator',
  'explore',
  'outfits',
  'p',
  'faq',
  'brand-terms',
  'brand-privacy-policy',
  'legal-notice',
  'accessibility-statement',
  'reco-catalog',
  'releases',
  'login',
  'myaccount',
  'checkout',
  'api',
]);

const marked = new WeakMap<object, unknown>();
/** A menu (from withSiteHrefs) with `soft` on every link to a category page, for SoftLink; worked out once per menu. */
export function withCategoriesMarked<T extends object>(data: T): T {
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(walk);
    if (!v || typeof v !== 'object') return v;
    const out = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return typeof out.href === 'string' && isCategory(out.href) ? { ...out, soft: true } : out;
  };
  if (!marked.has(data)) marked.set(data, walk(data));
  return marked.get(data) as T;
}
