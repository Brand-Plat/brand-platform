import 'server-only';

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { cache } from 'react';
import type { LandingContent } from '@/components/landing/types';
import { onContentChange } from '@/lib/data/content-reload';
import { namesIn, seedPath } from '@/lib/data/seed';

const DIR = seedPath('landing');

let index: Map<string, string> | null = null;
onContentChange('landing', () => {
  index = null;
});
function pages() {
  if (!index) {
    index = new Map();
    if (existsSync(DIR))
      for (const f of namesIn(DIR))
        if (f.endsWith('.json') && !f.endsWith('.phone.json')) {
          const { path: p } = JSON.parse(readFileSync(path.join(DIR, f), 'utf8')) as LandingContent;
          index.set(p, f.replace(/\.json$/, ''));
        }
  }
  return index;
}

/** Whether there's a landing page at this path ("/new-in-women/"). */
export function hasLanding(p: string): boolean {
  return pages().has(p);
}

function readLanding(p: string, phone: boolean): LandingContent | null {
  const name = pages().get(p);
  if (!name) return null;
  const file = path.join(DIR, `${name}${phone ? '.phone' : ''}.json`);
  return JSON.parse(readFileSync(existsSync(file) ? file : path.join(DIR, `${name}.json`), 'utf8')) as LandingContent;
}

/** readLanding, read once per request (React cache). */
export const getLanding = cache(readLanding);
