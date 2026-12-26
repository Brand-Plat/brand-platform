// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { signOut } from './session';

describe('the sign-out button', () => {
  let place: { protocol: string; href: string };
  beforeEach(() => {
    place = { protocol: 'https:', href: '/logout' };
    vi.stubGlobal('window', { location: place, setTimeout });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('goes home once the session is over', async () => {
    vi.stubGlobal('fetch', async () => new Response(null, { status: 204 }));
    await signOut();
    expect(place.href).toBe('/');
  });

  it('stays, and says so, when the session may still be open', async () => {
    vi.stubGlobal('fetch', async () => new Response('{"code":"SYSTEM_INTERNAL_ERROR"}', { status: 500 }));
    await signOut();
    expect(place.href).toBe('/logout');
    expect(document.body.textContent).toContain('still signed in');
  });
});
