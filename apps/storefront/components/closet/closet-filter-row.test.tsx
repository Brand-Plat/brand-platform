// @vitest-environment happy-dom
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { all, control, mount, press, type } from '@/components/ui/mount-for-test';
import type { Facet, FilterButton, Selection } from '@/lib/utils/filter-query';
import ClosetFilterRow from './closet-filter-row';

const button = (id: string, label: string, keys: string[]): FilterButton => ({
  id,
  label,
  facets: [
    {
      type: 'discrete',
      key: id,
      label,
      group: null,
      description: null,
      uriKey: id,
      options: keys.map((key) => ({ key, label: key, uriKey: key })),
    } satisfies Facet,
  ],
});
const KIND = 'product_groups';
const filters = [button(KIND, 'Kind', ['Shoes', 'Bags']), button('materials', 'Material', ['Wool', 'Silk'])];
const thing = (kind: string, material: string) => ({
  values: { [KIND]: [kind], materials: [material] },
  price: 100,
  toggles: [],
  added: '2026-01-01',
});
const items = [thing('Shoes', 'Wool'), thing('Shoes', 'Silk'), thing('Bags', 'Wool')];

let page: ReturnType<typeof mount>;
let applied: Selection[];
function Row() {
  const [selection, setSelection] = useState<Selection>({ values: {}, range: {}, toggles: [], sort: 'POPULARITY' });
  const apply = (next: Selection) => {
    applied.push(next);
    setSelection(next);
  };
  return <ClosetFilterRow filters={filters} items={items} applied={selection} onApply={apply} />;
}
const start = () => {
  applied = [];
  page = mount(<Row />);
};
afterEach(() => page.leave());

const openMaterial = async (choice: string) => {
  start();
  await press(control('filter by Material'));
  await press(control(choice));
};

describe('the filters of a closet', () => {
  it('counts each kind, and shows one', async () => {
    start();
    await press(control('Shoes 2'));
    expect(applied.at(-1)?.values[KIND]).toEqual(['Shoes']);
    expect(control('Shoes 2').getAttribute('aria-pressed')).toBe('true');
  });

  it('goes back to every kind', async () => {
    start();
    await press(control('Shoes 2'));
    await press(control('Everything 3'));
    expect(applied.at(-1)?.values[KIND]).toEqual([]);
  });
});

describe('the draft of a closet filter', () => {
  it('applies nothing while a filter is open', async () => {
    await openMaterial('Wool');
    expect(applied).toEqual([]);
    expect(control('Material Filter, 1 selected').getAttribute('aria-expanded')).toBe('true');
  });

  it('applies the draft when a filter closes, and counts kinds under it', async () => {
    await openMaterial('Wool');
    await type('Escape');
    expect(applied.at(-1)?.values.materials).toEqual(['Wool']);
    expect([all('Shoes 1').length, all('Everything 2').length]).toEqual([1, 1]);
  });

  it('applies the draft when another filter opens over it', async () => {
    await openMaterial('Silk');
    await press(control('Sort by'));
    expect(applied.at(-1)?.values.materials).toEqual(['Silk']);
    expect([...document.querySelectorAll('[role="dialog"]')].map((el) => el.id)).toEqual([
      'collection_view_sort-dropdown',
    ]);
  });

  it('keeps the first choice with a second filter’s', async () => {
    await openMaterial('Silk');
    await press(control('Sort by'));
    await press(control('Newest'));
    await press(control('Sort by'));
    expect(applied.at(-1)).toMatchObject({ sort: 'NEW_IN', values: { materials: ['Silk'] } });
  });

  it.each(['filter by Material', 'Sort by'])('gives the focus back to "%s" on close', async (name) => {
    start();
    await press(control(name));
    await type('Escape');
    expect(document.activeElement).toBe(control(name));
  });
});
