import { useSyncExternalStore } from 'react';
import type { BoardCategory } from '@/lib/data/types';

export type BoardSelection = {
  sort: 'Custom' | 'Recommended for you';
  availability: 'All items' | 'Only available items';
  offers: 'All prices' | 'Deals';
  category: BoardCategory[];
  brands: string[];
};

/** What a client component needs of an item to filter it. */
export type FilterFacts = { key: string; brand: string; category: BoardCategory; sale: boolean };

export const NO_FILTER: BoardSelection = {
  sort: 'Recommended for you',
  availability: 'All items',
  offers: 'All prices',
  category: [],
  brands: [],
};

export const CATEGORIES: { key: BoardCategory; label: string }[] = [
  { key: 'SHOES', label: 'Shoes' },
  { key: 'CLOTHING', label: 'Clothing' },
  { key: 'SPORTS', label: 'Sports' },
  { key: 'ACCESSORIES', label: 'Accessories' },
];

/** The radio filters, with their choices in order (the default is the one in NO_FILTER). */
export const RADIOS = {
  'Sort by': { key: 'sort', options: ['Custom', 'Recommended for you'] },
  // biome-ignore-start lint/style/useNamingConvention: these keys are the filter names in the saved boards
  Availability: { key: 'availability', options: ['All items', 'Only available items'] },
  Offers: { key: 'offers', options: ['All prices', 'Deals'] },
  // biome-ignore-end lint/style/useNamingConvention: only the filter names above
} as const;

export function matches(item: FilterFacts, s: BoardSelection) {
  if (s.offers === 'Deals' && !item.sale) return false;
  if (s.category.length && !s.category.includes(item.category)) return false;
  if (s.brands.length && !s.brands.includes(item.brand)) return false;
  return true;
}

let current = NO_FILTER;
const listeners = new Set<() => void>();

export function setBoardSelection(next: BoardSelection) {
  current = next;
  for (const listener of listeners) listener();
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

export const useBoardSelection = () =>
  useSyncExternalStore(
    subscribe,
    () => current,
    () => NO_FILTER,
  );
