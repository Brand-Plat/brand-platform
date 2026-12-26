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
  let m: RegExpMatchArray | null;
  if (
    (m = sitePath.match(/^\/creator\/([0-9a-f-]{36})\/items\/?(\?.*)?$/)) &&
    exists(content('closets', `${m[1]}.json`))
  )
    return `/creator/${m[1]}/items${m[2] ?? ''}`;
  if (
    (m = sitePath.match(/^\/outfits\/([\w-]+)\/?$/)) &&
    ID.test(m[1]!) &&
    exists(content('looks', 'outfits', `${m[1]}.json`))
  )
    return `/outfits/${m[1]}`;
  if (
    (m = sitePath.match(/^\/creator\/([0-9a-f-]{36})\/video\/([\w-]+)\/?$/)) &&
    exists(content('looks', 'videos', `${m[2]}.json`))
  )
    return `/creator/${m[1]}/video/${m[2]}`;
  if ((m = sitePath.match(/^\/creator\/([0-9a-f-]{36})\/?$/)) && exists(content('creators', `${m[1]}.json`)))
    return `/creator/${m[1]}`;
  if ((m = sitePath.match(/^\/([\w-]+)\.html$/)) && exists(content('products', `${m[1]}.json`))) return sitePath;
  return sitePath.startsWith('/') ? LIVE + sitePath : href;
}
