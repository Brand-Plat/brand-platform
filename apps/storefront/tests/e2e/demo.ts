import { readFileSync } from 'node:fs';
import path from 'node:path';

type Named = { name: string; page: string };
type Demo = {
  shoes: string;
  cap: string;
  shirt: string;
  brand: Named;
  brandByLink: string;
  brandListing: Named;
  brandWithApostrophe: string;
  collection: string;
  release: string;
  board: string;
};

const SEED_DIR = process.env.SEED_DIR ?? path.join(process.cwd(), '..', '..', 'seed');
export const DEMO = JSON.parse(readFileSync(path.join(SEED_DIR, 'content', 'e2e.json'), 'utf8')) as Demo;
