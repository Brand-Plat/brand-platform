import 'server-only';

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { cache } from 'react';
import type { Product } from '@/components/home/types';
import { onContentChange } from '@/lib/data/content-reload';
import { seedPath } from '@/lib/data/seed';

/** A picture, or a video by its HLS stream. */
export type ReleaseMedium = { src: string; alt: string } | { video: string; poster: string };
export type ReleaseBlock =
  | { type: 'ribbon'; brand: string; href: string }
  | {
      type: 'header';
      title: string;
      subtitle: string | null;
      intro: string | null;
      by: string | null;
      date: string | null;
      length: string | null;
      sponsored: boolean;
      image?: { alt: string; wide: string; narrow: string };
      video?: { wide: { src: string; poster: string } | null; narrow: { src: string; poster: string } | null };
    }
  | { type: 'text'; html: string }
  | { type: 'gallery'; items: ReleaseMedium[] }
  | { type: 'media'; wide: boolean; item: ReleaseMedium }
  | { type: 'products'; title: string; cta?: { text: string; href: string } | undefined; products: Product[] }
  | { type: 'pick'; title: string; text: string; product: Product | null }
  | { type: 'highlight'; title: string; text: string; item: ReleaseMedium | null; products: Product[] }
  | { type: 'quote'; text: string; by: string | null }
  | { type: 'brand'; title: string; text: string; href: string; image: { src: string; alt: string } | null }
  | {
      type: 'more';
      stories: { href: string; title: string; subtitle: string | null; image: { src: string; alt: string } }[];
    }
  | { type: 'subscribe' };
export type ReleasePage = {
  path: string;
  title: string;
  blocks: ReleaseBlock[];
  linkGroups: {
    title: string;
    more: { text: string; href: string } | null;
    links: { title: string; link: string; text: string }[];
  }[];
};

const DIR = seedPath('releases');
const ID = /^[A-Za-z0-9]{10,30}$/;

let index: Record<string, string> | null = null;
onContentChange('releases', () => {
  index = null;
});
/** The story pages there are, id → title. */
export function releaseIndex(): Record<string, string> {
  index ??= existsSync(path.join(DIR, 'index.json'))
    ? (JSON.parse(readFileSync(path.join(DIR, 'index.json'), 'utf8')) as Record<string, string>)
    : {};
  return index;
}

export const hasRelease = (id: string) => ID.test(id) && id in releaseIndex();

function readRelease(id: string): ReleasePage | null {
  if (!hasRelease(id)) return null;
  return JSON.parse(readFileSync(path.join(DIR, `${id}.json`), 'utf8')) as ReleasePage;
}

/** readRelease, read once per request (React cache). */
export const getRelease = cache(readRelease);
