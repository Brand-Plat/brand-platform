import 'server-only';

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { cache } from 'react';
import { BRAND_LISTS, brandList } from '@/lib/data/brands';
import { onContentChange } from '@/lib/data/content-reload';
import type { InfoView } from '@/lib/data/info-types';
import type { LinkGroup } from '@/lib/data/listings';
import { namesIn, seedPath } from '@/lib/data/seed';

export type SavedPage = {
  path: string;
  title: string;
  view?: InfoView;
  linkGroups: LinkGroup[];
  appBanner?: boolean;
  usp?: boolean;
  signedIn?: boolean;
  header?: boolean;
  footer?: boolean;
};

const DIRS = [path.join(process.cwd(), 'content', 'pages'), seedPath('pages')];

let index: Map<string, string> | null = null;
function pathIn(file: string): string | undefined {
  const head = readFileSync(file, 'utf8').slice(0, 400);
  return head.match(/"path":\s*"([^"]+)"/)?.[1];
}
function pages() {
  if (!index) {
    index = new Map();
    for (const dir of DIRS)
      for (const f of namesIn(dir).filter((name) => name.endsWith('.json') && !name.endsWith('.phone.json'))) {
        const p = pathIn(path.join(dir, f));
        if (p) index.set(p, path.join(dir, f.replace(/\.json$/, '')));
      }
    for (const [p, name] of [...index]) {
      const html = p.match(/^(.*\.html)\/$/)?.[1];
      if (html) index.set(html, name);
    }
  }
  return index;
}

const isBrandList = (p: string) => BRAND_LISTS.includes(p.toLowerCase());

/** Whether there's a page here at this path ("/brands/"). */
export function hasSavedPage(p: string): boolean {
  return isBrandList(p) || nameOf(p) !== undefined;
}

let lower: Map<string, string> | null = null;
onContentChange('saved-pages', () => {
  index = null;
  lower = null;
});
function nameOf(p: string): string | undefined {
  const exact = pages().get(p);
  if (exact !== undefined) return exact;
  lower ??= new Map([...pages()].map(([k, v]) => [k.toLowerCase(), v]));
  return lower.get(p.toLowerCase());
}

/** Every saved page's address, sorted. */
export function savedPagePaths(): string[] {
  return [...pages().keys(), ...BRAND_LISTS].sort();
}

/** Every saved e-gift card design ("/giftvouchers/happy-birthday.html"), in a fixed order. */
export function savedGiftDesigns(): string[] {
  return [...pages().keys()].filter((p) => /^\/giftvouchers\/[^/]+\.html$/.test(p)).sort();
}

function readSavedPage(p: string, phone: boolean): SavedPage | null {
  if (isBrandList(p)) {
    const { title, ...lists } = brandList(p.toLowerCase())!;
    return { path: p, title: `${title} | Brand`, view: { kind: 'brands', ...lists }, linkGroups: [], appBanner: false };
  }
  const name = nameOf(p);
  if (!name) return null;
  const file = `${name}${phone ? '.phone' : ''}.json`;
  return JSON.parse(readFileSync(existsSync(file) ? file : `${name}.json`, 'utf8')) as SavedPage;
}

/** readSavedPage, read once per request (React cache). */
export const getSavedPage = cache(readSavedPage);
