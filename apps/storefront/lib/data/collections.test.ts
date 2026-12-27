import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Board } from './boards';
import type { Collection } from './collections';
import { useSampleShop } from './testing/sample-shop';

let shop: ReturnType<typeof useSampleShop>;
beforeAll(() => {
  shop = useSampleShop();
});
afterAll(() => shop.remove());

describe('getCollection', () => {
  let getCollection: (id: string, search?: string) => Collection | null;
  beforeAll(async () => {
    ({ getCollection } = await import('./collections'));
  });
  const namesIn = (id: string, search = '') => getCollection(id, search)?.products.map((p) => p.name);

  it('puts the chosen products first, then those that fit the theme', () => {
    const names = namesIn('savedOne') ?? [];
    expect(names[0]).toBe('Cotton dress - white');
    expect(names.slice(1).sort()).toEqual([
      'Linen dress - Summer dress - black',
      'Premium handbag - red',
      'Running shoe - blue',
    ]);
    expect(getCollection('savedOne')).not.toHaveProperty('theme');
  });

  it('keeps the products the address asks for', () => {
    expect(namesIn('savedOne', '?color=black')).toEqual(['Linen dress - Summer dress - black']);
  });

  it('makes a page from the best card that links to it', () => {
    const page = getCollection('withCards');
    expect(page?.header).toEqual({
      title: 'With cards',
      subtitle: 'Sub',
      description: null,
      image: { alt: 'Wide', wide: '/w.jpg', narrow: '/n.jpg' },
      lowLogo: true,
      follow: 'Beta',
    });
    expect(page?.products.map((p) => p.name)).toEqual(['Running shoe - blue', 'Old shoe - Grey']);
  });

  it.each([
    ['plainTile', 'Dresses to love'],
    ['noTitle', undefined],
    ['fromExplore', 'From explore'],
  ])('titles the page a tile links to: %s', (id, title) => {
    expect(getCollection(id)?.header?.title).toBe(title);
  });

  it('opens a gift card at a saved design', () => {
    expect(getCollection('giftCards')?.products.map((p) => p.href)).toEqual(['/giftvouchers/happy-day.html']);
  });

  it('has no page nothing links to', () => {
    expect(getCollection('none')).toBeNull();
  });
});

describe('getBoard', () => {
  let getBoard: (id: string) => Board | null;
  beforeAll(async () => {
    ({ getBoard } = await import('./boards'));
  });

  it.each([
    ['savedBoard', 'Saved trainers', 'women'],
    ['homeBoard', 'Board of dresses', 'women'],
    ['menBoard', 'Board', 'men'],
  ])('shows %s as "%s", with products for %s', (id, title, wearer) => {
    const board = getBoard(id);
    expect(board?.title).toBe(title);
    expect([...new Set(board?.items.map((i) => i.shop))]).toEqual([wearer]);
  });
});
