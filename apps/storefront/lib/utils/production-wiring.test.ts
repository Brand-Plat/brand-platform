import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import storefrontConfig from '../../next.config';
import { proxy } from '../../proxy';
import { SECURITY_HEADERS } from './production-rules';

describe('what a production server is started with', () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each(['phase-production-build', 'phase-production-server'])('refuses demo media in %s', (phase) => {
    vi.stubEnv('SEED_MEDIA_ORIGINS', 'img=https://pictures.example/');
    vi.stubEnv('DEMO_CONTENT', '');
    expect(() => storefrontConfig(phase)).toThrow(/Demo content found/);
  });

  it('refuses a seed folder, and accepts it only for a private demo', () => {
    const seed = mkdtempSync(path.join(tmpdir(), 'seed-'));
    try {
      vi.stubEnv('SEED_MEDIA_ORIGINS', '');
      vi.stubEnv('SEED_DIR', seed);
      vi.stubEnv('DEMO_CONTENT', '');
      expect(() => storefrontConfig('phase-production-server')).toThrow(/the seed folder/);
      vi.stubEnv('DEMO_CONTENT', '1');
      expect(storefrontConfig('phase-production-server').env).toEqual({ DEMO_CONTENT: '1' });
    } finally {
      rmSync(seed, { recursive: true });
    }
  });

  it('tells the pages when it is not a demo', () => {
    vi.stubEnv('DEMO_CONTENT', '0');
    expect(storefrontConfig('phase-development-server').env).toEqual({ DEMO_CONTENT: '' });
  });

  it('sends the security headers', async () => {
    const config = storefrontConfig('phase-development-server');
    expect(await config.headers?.()).toEqual([{ source: '/:path*', headers: SECURITY_HEADERS }]);
  });

  it('keeps every cookie of the home page to https', () => {
    vi.stubEnv('NODE_ENV', 'production');
    const cookies = proxy(new NextRequest('https://www.brand.example/women-home')).cookies.getAll();
    expect(cookies.map(({ name, secure }) => [name, secure])).toEqual([
      ['home_visit', true],
      ['home_visitor', true],
      ['home_shop', true],
    ]);
  });
});
