import 'server-only';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { cache } from 'react';
import type { Look } from '@/components/look/types';
import { withLive } from '@/lib/data/live';
import { getNewLook } from '@/lib/data/new-looks';
import { seedPath } from '@/lib/data/seed';

const ID = /^[\w-]{1,64}$/;
const LIVE = 'https://www.brand.example';
const content = seedPath;

const API_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const getLook = cache(async (kind: 'outfits' | 'videos', id: string): Promise<Look | null> => {
  if (!ID.test(id)) return null;
  if (kind === 'outfits' && API_ID.test(id)) return getNewLook(id);
  try {
    return withLive(JSON.parse(await readFile(content('looks', kind, `${id}.json`), 'utf8')) as Look);
  } catch {
    return null;
  }
});

const exists = cache((file: string) => existsSync(file));

export function lookHref(href: string): string {
  const sitePath = href.startsWith(LIVE) ? href.slice(LIVE.length) || '/' : href;
  const items = sitePath.match(/^\/creator\/([0-9a-f-]{36})\/items\/?(\?.*)?$/);
  if (items && exists(content('closets', `${items[1]}.json`))) return `/creator/${items[1]}/items${items[2] ?? ''}`;
  const outfit = sitePath.match(/^\/outfits\/([\w-]+)\/?$/);
  if (outfit && ID.test(outfit[1]!) && exists(content('looks', 'outfits', `${outfit[1]}.json`)))
    return `/outfits/${outfit[1]}`;
  const video = sitePath.match(/^\/creator\/([0-9a-f-]{36})\/video\/([\w-]+)\/?$/);
  if (video && exists(content('looks', 'videos', `${video[2]}.json`))) return `/creator/${video[1]}/video/${video[2]}`;
  const creator = sitePath.match(/^\/creator\/([0-9a-f-]{36})\/?$/);
  if (creator && exists(content('creators', `${creator[1]}.json`))) return `/creator/${creator[1]}`;
  const product = sitePath.match(/^\/([\w-]+)\.html$/);
  if (product && exists(content('products', `${product[1]}.json`))) return sitePath;
  return sitePath.startsWith('/') ? LIVE + sitePath : href;
}
