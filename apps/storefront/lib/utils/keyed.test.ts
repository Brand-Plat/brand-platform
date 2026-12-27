import { expect, it } from 'vitest';
import { keyed, upTo } from './keyed';

it('gives each item its own key, also when one comes again', () => {
  expect(keyed(['a', 'b', 'a', 'a'], (name) => name)).toEqual([
    { key: 'a', item: 'a' },
    { key: 'b', item: 'b' },
    { key: 'a~2', item: 'a' },
    { key: 'a~3', item: 'a' },
  ]);
});

it('keeps an item’s key when another comes before it', () => {
  const keyOf = (names: string[]) => keyed(names, (name) => name).find(({ item }) => item === 'summer')?.key;
  expect(keyOf(['new', 'summer'])).toBe(keyOf(['summer']));
});

it('never gives two items one key when a name looks like a repeat', () => {
  const keys = keyed(['a', 'a', 'a~2'], (name) => name).map(({ key }) => key);
  expect(new Set(keys).size).toBe(3);
});

it('counts the places of a row', () => {
  expect(upTo(3)).toEqual([0, 1, 2]);
});
