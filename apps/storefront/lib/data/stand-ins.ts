import 'server-only';

import { onContentChange } from '@/lib/data/content-reload';
import { siteHref } from '@/lib/data/links';
import { releaseIndex } from '@/lib/data/releases';
import { namesIn, seedPath } from '@/lib/data/seed';

const SITE = 'https://www.brand.example';

let products: string[] | null = null;
onContentChange('stand-ins', () => {
  products = null;
});
const savedProducts = () =>
  (products ??= namesIn(seedPath('products'))
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.slice(0, -5))
    .sort());

function pick<T>(list: T[], key: string): T | null {
  if (!list.length) return null;
  let h = 0;
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return list[h % list.length]!;
}

/** Where a story's link goes: the local page, or a saved stand-in for a story page or product. */
export function storyHref(href: string): string {
  const local = siteHref(href);
  if (!local.startsWith(SITE)) return local;
  const { pathname } = new URL(local);
  if (/^\/releases\/[\w-]+\/?$/.test(pathname)) {
    const id = pick(Object.keys(releaseIndex()).sort(), pathname);
    return id ? `/releases/${id}/` : local;
  }
  if (/^\/[\w-]+\.html$/.test(pathname)) {
    const slug = pick(savedProducts(), pathname);
    return slug ? `/${slug}.html` : local;
  }
  return local;
}

function releaseByTitle(text: string): string | null {
  const t = text.toLowerCase();
  const hit = Object.entries(releaseIndex())
    .sort(([a], [b]) => a.localeCompare(b))
    .find(([, title]) => {
      const name = title
        .replace(/:?\s*-\s*STORIES on Brand$/i, '')
        .trim()
        .toLowerCase();
      return name.length > 3 && t.includes(name);
    });
  return hit ? `/releases/${hit[0]}/` : null;
}

/**
 * A page's tiles with every link that would still go to Brand sent to a local
 * stand-in, as the stories do: a story page with the same title when one was
 * saved, otherwise a steady pick among the saved story pages or products.
 */
export function withStandIns<T>(data: T): T {
  const texts = (v: unknown): string =>
    typeof v === 'string'
      ? v + ' '
      : Array.isArray(v)
        ? v.map(texts).join('')
        : v && typeof v === 'object'
          ? Object.values(v).map(texts).join('')
          : '';
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(walk);
    if (!v || typeof v !== 'object') return v;
    const words = texts(v);
    return Object.fromEntries(
      Object.entries(v).map(([k, x]) => {
        if ((k === 'href' || k === 'link') && typeof x === 'string' && x.startsWith(SITE)) {
          const { pathname } = new URL(x);
          if (/^\/releases\//.test(pathname)) return [k, releaseByTitle(words) ?? storyHref(x)];
          if (/^\/[\w-]+\.html$/.test(pathname)) return [k, storyHref(x)];
          return [k, x];
        }
        return [k, walk(x)];
      }),
    );
  };
  return walk(data) as T;
}
