import { afterEach, describe, expect, it, vi } from 'vitest';
import { targetWithin } from './target';

const ORIGIN = 'https://www.brand.example';

describe('targetWithin', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('works in a browser that has no URL.parse', () => {
    class OlderUrl extends URL {}
    Object.defineProperty(OlderUrl, 'parse', { value: undefined });
    vi.stubGlobal('URL', OlderUrl);
    expect(targetWithin('/cart', ORIGIN)).toBe('/cart');
    expect(targetWithin('/\\evil.example', ORIGIN)).toBe('/myaccount/');
  });

  it('refuses an address that cannot be read', () => {
    expect(targetWithin('/\\[', ORIGIN)).toBe('/myaccount/');
  });

  it.each([
    ['/cart', '/cart'],
    ['/checkout/confirm/?step=2#pay', '/checkout/confirm/?step=2#pay'],
  ])('keeps the shop page %s', (wanted, expected) => {
    expect(targetWithin(wanted, ORIGIN)).toBe(expected);
  });

  it.each([
    '//evil.example',
    '/\\evil.example',
    '/\t/evil.example',
    '/\n/evil.example',
    '/.//evil.example',
    'https://evil.example/',
    'javascript:alert(1)',
    'cart',
    '',
    null,
  ])('refuses %j and goes to the account page', (wanted) => {
    expect(targetWithin(wanted, ORIGIN)).toBe('/myaccount/');
  });
});
