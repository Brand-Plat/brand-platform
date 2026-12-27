import 'server-only';
import { existsSync, type FSWatcher, watch } from 'node:fs';
import { seedPath } from '@/lib/data/seed';

type State = { resets: Map<string, Set<() => void>>; watcher: FSWatcher | null };
const KEY = Symbol.for('storefront.contentReload.v2');
const store = globalThis as unknown as Record<symbol, State | undefined>;
const state: State = store[KEY] ?? { resets: new Map(), watcher: null };
store[KEY] = state;

/**
 * Runs `reset` whenever a file under content/ changes, in development only.
 * `name` identifies the reader; every copy of it that registers is reset.
 */
export function onContentChange(name: string, reset: () => void): void {
  if (process.env.NODE_ENV !== 'development') return;
  let resets = state.resets.get(name);
  if (!resets) {
    resets = new Set();
    state.resets.set(name, resets);
  }
  resets.add(reset);
  if (state.watcher || !existsSync(seedPath())) return;
  state.watcher = watch(seedPath(), { recursive: true, persistent: false }, () => {
    for (const resets of state.resets.values()) for (const run of resets) run();
  });
  state.watcher.on('error', () => {
    state.watcher?.close();
    state.watcher = null;
  });
}
