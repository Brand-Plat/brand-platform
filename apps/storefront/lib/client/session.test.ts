import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { endSession, markSignedIn } from './session';

const answer = (status: number, body?: object) => async () =>
  new Response(body ? JSON.stringify(body) : null, { status });

describe('sign-out', () => {
  let page: { cookie: string };
  beforeEach(() => {
    page = { cookie: 'signed-in=1' };
    vi.stubGlobal('document', page);
    vi.stubGlobal('location', { protocol: 'https:' });
  });
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ['the server ended the session', answer(204)],
    ['the session had already ended', answer(401, { code: 'AUTH_TOKEN_REVOKED' })],
  ])('is done when %s', async (_, fetched) => {
    vi.stubGlobal('fetch', fetched);
    expect(await endSession()).toBe(true);
    expect(page.cookie).toMatch(/^signed-in=; .*max-age=0/);
  });

  it.each([
    ['the server failed', answer(500, { code: 'SYSTEM_INTERNAL_ERROR' })],
    [
      'the server cannot be reached',
      async () => {
        throw new TypeError('fetch failed');
      },
    ],
  ])('is not claimed when %s', async (_, fetched) => {
    vi.stubGlobal('fetch', fetched);
    expect(await endSession()).toBe(false);
    expect(page.cookie).toBe('signed-in=1');
  });

  it('gives up on a server that never answers', async () => {
    vi.stubGlobal('AbortSignal', { timeout: () => AbortSignal.abort() });
    vi.stubGlobal('fetch', async (_: string, { signal }: RequestInit) => {
      signal?.throwIfAborted();
      return new Response(null, { status: 204 });
    });
    expect(await endSession()).toBe(false);
    expect(page.cookie).toBe('signed-in=1');
  });

  it('marks the browser with a cookie that https keeps to https', () => {
    markSignedIn(true);
    expect(page.cookie).toMatch(/; secure$/);
    vi.stubGlobal('location', { protocol: 'http:' });
    markSignedIn(true);
    expect(page.cookie).not.toContain('secure');
  });
});
