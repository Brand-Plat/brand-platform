import { describe, expect, it } from 'vitest';
import { FACETS } from '@/lib/data/testing/sample-shop';
import { readClosetQuery } from './closet-filters';
import { type Facet, readSelection, selectionHref } from './filter-query';

const facets = FACETS as Facet[];

describe('a listing address', () => {
  it.each([
    ['', '?brand=beta.gamma', { values: { brands: ['BETA', 'GAMMA'] } }],
    ['', '?size=38,39.5', { values: { sizes: ['38', '39.5'] } }],
    ['beta_black_size-39~5', '?brand=gamma', { values: { brands: ['BETA'], colors: ['BLACK'], sizes: ['39.5'] } }],
    ['', '?color=unknown', { values: {} }],
    ['', '?price_from=500', { range: { prices: [500, 10_000] } }],
    ['', '?price_to=500', { range: { prices: [100, 500] } }],
    ['', '?sale=true', { toggles: ['sales'] }],
    ['', '?sale=false', { toggles: [] }],
    ['', '?order=price&dir=desc', { sort: 'PRICE_DESC' }],
    ['', '?order=price', { sort: 'POPULARITY' }],
  ])('reads %s%s', (segment, search, expected) => {
    expect(readSelection(search, facets, segment)).toMatchObject(expected);
  });

  const address = '?brand=gamma.beta&size=39.5&color=black&upper_material=linen&price_to=900&sale=true&order=sale';
  it.each([
    [true, '/x/beta.gamma_black_size-39~5/?gender=4&price_to=900&sale=true&upper_material=linen&order=sale'],
    [
      false,
      '/x/?gender=4&brand=beta.gamma&color=black&price_to=900&sale=true&size=39.5&upper_material=linen&order=sale',
    ],
  ])('writes a choice back, brands, colours and sizes in the path: %s', (inPath, expected) => {
    const selection = readSelection(address, facets);
    expect(selectionHref('/x/', '?gender=4&sale=false&p=3', selection, facets, inPath)).toBe(expected);
  });
});

describe('a closet address', () => {
  const [brands, , , , prices, sales] = facets as [Facet, Facet, Facet, Facet, Facet, Facet];
  const filters = [{ id: 'all', label: 'All', facets: [brands, prices, sales] }];
  it.each([
    ['brands=BETA.unknown', { values: { brands: ['BETA'] } }],
    ['brands=', { values: {} }],
    ['price_from=900&price_to=200', { range: { prices: [200, 900] } }],
    ['price_from=100&price_to=10000', { range: {} }],
    ['price_from=x', { range: {} }],
    ['sale=true&order=price&dir=asc', { toggles: ['sales'], sort: 'PRICE_ASC' }],
  ])('reads %s', (query, expected) => {
    expect(readClosetQuery(Object.fromEntries(new URLSearchParams(query)), filters)).toMatchObject(expected);
  });
});
