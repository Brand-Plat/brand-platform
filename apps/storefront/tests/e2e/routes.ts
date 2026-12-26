import fs from 'node:fs';
import path from 'node:path';

const SEED = path.join(__dirname, '..', '..', '..', '..', 'seed', 'content');
const OWN = path.join(__dirname, '..', '..', 'content');
const folder = (dir: string) => path.join(dir === 'pages' ? OWN : SEED, dir);
const FULL = !!process.env.E2E_FULL;

const files = (dir: string) =>
  fs.existsSync(folder(dir))
    ? fs
        .readdirSync(folder(dir))
        .filter((f) => f.endsWith('.json') && !f.endsWith('.phone.json'))
        .sort()
    : [];

const read = (dir: string, file: string) => JSON.parse(fs.readFileSync(path.join(folder(dir), file), 'utf8'));

function pick<T>(list: T[], n = 3): T[] {
  if (FULL || list.length <= n) return list;
  const out = new Set<T>([list[0]!, list[Math.floor(list.length / 2)]!, list[list.length - 1]!]);
  for (let i = 1; out.size < n && i < list.length; i++) out.add(list[i]!);
  return [...out];
}

function byPath(dir: string): string[] {
  return files(dir)
    .map((f) => read(dir, f).path as string | undefined)
    .filter((p): p is string => !!p);
}

export type Route = { kind: string; path: string; signedIn?: boolean };

const PAGES: { path?: string; signedIn?: boolean }[] = files('pages').map((f) => read('pages', f));
const SIGNED_IN = new Set(PAGES.flatMap((p) => (p.signedIn && p.path ? [p.path] : [])));

function creatorRoutes(add: (kind: string, paths: string[]) => void) {
  const creators = files('creators').map((f) => read('creators', f));
  add(
    'creator',
    creators.map((c) => `/creator/${c.id}`),
  );
  add(
    'creator-items',
    files('closets')
      .map((f) => read('closets', f))
      .map((c) => `/creator/${c.id}/items/?collection=${encodeURIComponent(c.collection)}`),
  );
  add(
    'creator-video',
    creators.flatMap((c) =>
      (c.posts ?? [])
        .filter((p: { type: string }) => p.type === 'video')
        .map((p: { id: string }) => `/creator/${c.id}/video/${p.id}`),
    ),
  );
}

export function routes(): Route[] {
  const out: Route[] = [];
  const add = (kind: string, paths: string[], n = 3) => {
    for (const p of pick(paths, n)) out.push({ kind, path: p });
  };

  add('home', ['/', '/women-home', '/men-home', '/kids-home'], 4);
  add('get-the-look', ['/get-the-look-women', '/get-the-look-men'], 2);
  add('stories', ['/stories/'], 1);
  add('sign-in', ['/login'], 1);
  add('bag', ['/cart/'], 1);

  creatorRoutes(add);
  add(
    'outfit',
    files('looks/outfits').map((f) => `/outfits/${f.replace(/\.json$/, '')}/`),
  );
  add(
    'product',
    files('products').map((f) => `/${f.replace(/\.json$/, '')}.html`),
    5,
  );
  add('listing', byPath('listings'), 5);
  add('landing', byPath('landing'), 4);
  add('explore', byPath('explore'));
  add('collection', byPath('collections'));
  add('release', byPath('releases'));
  add('board', byPath('boards'));

  const pages = PAGES.flatMap((p) => (p.path && !SIGNED_IN.has(p.path) ? [p.path] : []));
  add('help', ['/faq/', '/faq/Delivery/'], 2);
  add('policy', ['/brand-terms/', '/brand-privacy-policy/', '/legal-notice/', '/accessibility-statement/'], 4);
  add('page', pages, 8);
  add('brands', ['/brands/', '/brands/women/', '/brands/shoes/'], 3);

  for (const p of ['/myaccount', ...SIGNED_IN]) out.push({ kind: 'account', path: p, signedIn: true });
  return out;
}

/** Addresses that must show the "gone out of style" page with a 404. */
export const MISSING = [
  '/outfits/made-up-id/',
  '/creator/made-up-id',
  '/made-up-product-xyz.html',
  '/some/unknown/page',
  '/faq/made-up.html',
  '/p/made-up/',
  '/collections/made-up-id/',
];
