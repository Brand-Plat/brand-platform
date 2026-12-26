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

export function siteHref(href: string): string {
  let u: URL;
  try {
    u = new URL(href, SITE);
  } catch {
    return href;
  }
  // Our own pages are linked as http:// and without "www." too.
  if (u.origin !== SITE) {
    if (!/^https?:$/.test(u.protocol) || !/^(www\.)?brand\.example$/.test(u.hostname)) return href;
    u = new URL(u.pathname + u.search + u.hash, SITE);
    href = u.href;
  }
  const inner = u.pathname.match(/^\/(https?:\/\/?.*)$/);
  if (inner) return siteHref(inner[1]!.replace(/^(https?:)\/(?!\/)/, '$1//') + u.search + u.hash);
  if (/\/\/+/.test(u.pathname)) u = new URL(u.pathname.replace(/\/{2,}/g, '/') + u.search + u.hash, SITE);
  const moved = (gone.moved as Record<string, string>)[
    u.pathname.endsWith('.html') ? u.pathname : u.pathname.replace(/\/?$/, '/')
  ];
  if (moved) return siteHref(moved);
  const same = SAME_PAGE[u.pathname.endsWith('.html') ? u.pathname : u.pathname.replace(/\/?$/, '/')];
  if (same) return same + u.search;
  const tracking = [...u.searchParams.keys()].every((k) => k.startsWith('_') || k === 'lang');
  if (HOMES[u.pathname] && (tracking || /-home\/?$/.test(u.pathname))) return HOMES[u.pathname]!;
  const look = u.pathname.match(/^\/(get-the-look-(?:women|men))\/?$/);
  if (look) return `/${look[1]}${u.search}`;
  if (/^\/login\/?$/.test(u.pathname)) return `/login${u.search}`;
  if (/^\/cart\/?$/.test(u.pathname)) return '/cart/';
  const account = u.pathname.match(/^\/myaccount(\/(?:orders|returns))?\/?$/);
  if (account) return `/myaccount${account[1] ?? ''}`;
  if (/^\/(faq|p|brand-terms|brand-privacy-policy|legal-notice|accessibility-statement)(\/|$)/.test(u.pathname))
    return `${/\.html$/.test(u.pathname) ? u.pathname : u.pathname.replace(/\/?$/, '/')}${u.hash}`;
  const page = /\/$|\.[a-z]+$/i.test(u.pathname) ? u.pathname : `${u.pathname}/`;
  if (tracking && hasLanding(page)) return page;
  if (tracking && hasSavedPage(page)) return page;
  if (hasListing(page, u.search)) return page + u.search;
  const sized = page.match(/^(\/[a-z0-9-]+\/(?:[a-z0-9.-]+\/)?)__size-[^/]+\/$/);
  if (sized && hasListing(sized[1]!, '')) return sized[1]!;
  const colour = page.match(/^(\/[a-z0-9-]+\/)(?:([a-z0-9.-]+))?_([a-z-]+)\/$/);
  if (colour) {
    const base = colour[1] + (colour[2] ? `${colour[2]}/` : '');
    const q = new URLSearchParams(u.search);
    q.set('color', colour[3]!);
    if (hasListing(base, `?${q}`)) return `${base}?${q}`;
  }
  const collection = collectionId(u.href);
  if (collection && hasCollection(collection)) return `/collections/${collection}/${u.search}`;
  const board = boardId(u.href);
  if (board && hasBoard(board)) return `/boards/${board}/${u.search}`;
  const release = u.pathname.match(/^\/releases\/([\w-]+)\/?$/);
  if (release && hasRelease(release[1]!)) return `/releases/${release[1]}/`;
  const brand = exploreName(u.href);
  if (brand && hasExplore(brand)) return `/explore/${brand}/`;
  const out = lookHref(u.href);
  if (!out.startsWith(SITE)) return out;
  return standIn(new URL(out).pathname) ?? out;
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

function standIn(pathname: string): string | null {
  if (/^\/[\w-]+\.html$/.test(pathname)) return standInProduct(pathname);
  if (/^\/reco-catalog\/self\/[A-Za-z0-9+=%-]+\/?$/.test(pathname)) return pathname;
  const reco = pathname.match(/^\/reco-catalog\/([A-Za-z0-9-]+)\//);
  if (reco) {
    const wanted = reco[1]!.toUpperCase();
    const own = savedProducts().some((s) => skuOf(s) === wanted);
    const sku = own ? wanted : skuOf(steadyPick(savedProducts(), pathname) ?? '');
    return sku ? `/reco-catalog/${sku}/` : null;
  }
  const shop = pathname.match(/^\/explore\/([a-z0-9-]+?)-(?:women|men|kids)\/?$/);
  if (shop && hasExplore(shop[1]!)) return `/explore/${shop[1]}/`;
  if (/^\/stories\/[0-9a-f]{16}\/?$/.test(pathname)) {
    const page = steadyPick(
      savedPagePaths().filter((p) => /^\/stories\/[0-9a-f]{16}\/$/.test(p)),
      pathname,
    );
    return page ?? null;
  }
  if (/^\/releases\/[\w-]+\/?$/.test(pathname)) {
    const id = steadyPick(
      Object.keys(releaseIndex())
        .filter((k) => !/not-found/.test(k))
        .sort(),
      pathname,
    );
    return id ? `/releases/${id}/` : null;
  }
  if (/^\/outfits\/[\w-]+\/?$/.test(pathname)) {
    const id = steadyPick(savedIds('looks/outfits'), pathname);
    return id ? `/outfits/${id}` : null;
  }
  if (/^\/creator\/[0-9a-f-]{36}\/?$/.test(pathname)) {
    const id = steadyPick(savedIds('creators'), pathname);
    return id ? `/creator/${id}` : null;
  }
  if (/^\/giftvouchers\/[\w-]+\.html$/.test(pathname))
    return steadyPick(
      savedPagePaths().filter((p) => p.startsWith('/giftvouchers/')),
      pathname,
    );
  if (/^\/(?:your-boards|boards)\/[\w-]+\/?$/.test(pathname)) {
    const id = steadyPick(savedIds('boards'), pathname);
    return id ? `/boards/${id}/` : null;
  }
  if (/^\/collections\/[\w-]+\/?$/.test(pathname)) {
    const id = steadyPick(savedCollections(), pathname);
    return id ? `/collections/${id}/` : null;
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
