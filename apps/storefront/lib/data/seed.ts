import 'server-only';
import { type Dirent, readdirSync } from 'node:fs';
import path from 'node:path';

export const SEED_DIR = path.resolve(process.env.SEED_DIR ?? path.join(process.cwd(), '..', '..', 'seed'));

/** A file or folder under seed/content. */
export const seedPath = (...parts: string[]) => path.join(SEED_DIR, 'content', ...parts);

/** What is in a folder: nothing when the demo content isn't there. */
export function entriesIn(folder: string): Dirent[] {
  try {
    return readdirSync(folder, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
}
export const namesIn = (folder: string) => entriesIn(folder).map((entry) => entry.name);
