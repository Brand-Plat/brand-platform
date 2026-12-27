import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Listing } from './listings';
import { useSampleShop } from './testing/sample-shop';

const SITE = 'https://www.brand.example';

let shop: ReturnType<typeof useSampleShop>;
let getListing: (path: string, page?: number, search?: string) => Listing | null;
beforeAll(async () => {
  shop = useSampleShop();
  ({ getListing } = await import('./listings'));
});
afterAll(() => shop.remove());

describe('getListing, for a page made from other content', () => {
  it('gives a page below a saved one that page in its tree, opened', () => {
    const page = getListing('/womens-clothing-dresses/');
    expect(page?.tree?.[0]).toEqual({
      name: 'Clothing',
      href: `${SITE}/womens-clothing/`,
      children: [
        { name: 'Dresses', current: true, children: [{ name: 'Maxi', href: `${SITE}/womens-maxi-dresses/` }] },
        { name: 'Jackets', href: `${SITE}/womens-clothing-jackets/` },
      ],
    });
    expect(page?.breadcrumbs.map((b) => b.name)).toEqual(['Women', 'Clothing', 'Dresses']);
    expect(page?.tiles.map((t) => t.name)).toEqual(['Cotton dress - white', 'Linen dress - Summer dress - black']);
  });

  it('makes a page from the menu, with the tab as its parent', () => {
    const page = getListing('/womens-shoes-boots/');
    expect(page?.metaTitle).toBe('Boots for women | Brand');
    expect(page?.breadcrumbs.map((b) => b.name)).toEqual(['Women', 'Shoes', 'Boots']);
  });

  it.each([
    ['/womens-linen/', 'Linen'],
    ['/womens-knits/', 'Womens knits'],
    ['/womens-knits/delta-sport/', 'Delta Sport Womens knits'],
    ['/alpha-works/', 'Alpha Works Catalogue'],
  ])('titles the page made from the address %s "%s"', (path, title) => {
    expect(getListing(path)?.heading).toBe(title);
  });
});

describe('getListing, with a choice', () => {
  it('reads filters from the path and the query, and names them', () => {
    const page = getListing('/womens-clothing/alpha-works_black/', 1, '?upper_material=linen');
    expect(Object.values(page?.selection.values ?? {})).toEqual([['ALPHA-WORKS'], ['BLACK'], ['LINEN']]);
    expect(page?.href).toBe('/womens-clothing/alpha-works_black/?upper_material=linen');
    expect(page?.title).toBe('Alpha Works Black Clothing - Linen');
    expect(page?.tiles.map((t) => t.brand)).toEqual(['Alpha Works']);
  });

  it('says so when nothing fits, and offers others and the page without filters', () => {
    const page = getListing('/womens-clothing/', 1, '?price_from=9999&color=white');
    expect(page?.total).toBe(0);
    expect(page?.empty?.reset).toBe('/womens-clothing/');
    expect(page?.empty?.others.length).toBeGreaterThan(0);
  });

  it('sends a search for just a brand to that brand, and searches for other words', () => {
    expect(getListing('/women/', 1, '?q=beta')?.moved).toBe('/women/beta/');
    const found = getListing('/women/', 1, '?q=dress');
    expect(found?.moved).toBeUndefined();
    expect(found?.tiles.map((t) => t.brand)).toEqual(['Alpha Works', 'Alpha Works']);
    expect(found?.breadcrumbs.at(-1)?.name).toBe('‘dress’');
  });

  it.each([0, 1.5, 2])('has no page %s of a listing with one page', (page) => {
    expect(getListing('/womens-clothing/', page)).toBeNull();
  });

  it('has nothing at an address the content does not link', () => {
    expect(getListing('/nothing-here/')).toBeNull();
  });
});
