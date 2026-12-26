import 'server-only';

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { cache } from 'react';
import type { Explore } from '@/components/explore/explore-page';
import type { LinkGroup } from '@/lib/data/listings';
import { seedPath } from '@/lib/data/seed';

export type ExploreData = Explore & { linkGroups: LinkGroup[] };

const DIR = seedPath('explore');
const NAME = /^[a-z0-9-]+$/;

/** Whether this project has a brand page for "/explore/<name>/". */
export const hasExplore = (name: string) => NAME.test(name) && existsSync(path.join(DIR, `${name}.json`));

function readExplore(name: string, phone: boolean): ExploreData | null {
  if (!hasExplore(name)) return null;
  const file = path.join(DIR, `${name}${phone ? '.phone' : ''}.json`);
  return JSON.parse(readFileSync(existsSync(file) ? file : path.join(DIR, `${name}.json`), 'utf8')) as ExploreData;
}

/** The brand page name in an address ("https://www.brand.example/explore/<name>/"), or null. */
export const exploreName = (href: string): string | null =>
  new URL(href, 'https://www.brand.example').pathname.match(/^\/explore\/([a-z0-9-]+)\/?$/)?.[1] ?? null;

/** readExplore, read once per request (React cache). */
export const getExplore = cache(readExplore);
