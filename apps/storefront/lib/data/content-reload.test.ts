import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

let seed: string;

beforeEach(() => {
  seed = mkdtempSync(path.join(tmpdir(), 'content-reload-'));
  vi.stubEnv('NODE_ENV', 'development');
  vi.stubEnv('SEED_DIR', seed);
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(seed, { recursive: true, force: true });
});

it('lets a page load in development when the demo content is not there', async () => {
  const { onContentChange } = await import('./content-reload');

  expect(() => onContentChange('links', () => {})).not.toThrow();
});

it('reads the content again when a file in it changes in development', async () => {
  mkdirSync(path.join(seed, 'content'));
  const { onContentChange } = await import('./content-reload');
  let reads = 0;
  onContentChange('links', () => {
    reads += 1;
  });

  await vi.waitFor(() => {
    writeFileSync(path.join(seed, 'content', 'links.json'), '{}');
    expect(reads).toBeGreaterThan(0);
  });
});
