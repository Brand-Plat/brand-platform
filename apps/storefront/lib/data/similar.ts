import 'server-only';
import { cache } from 'react';

import { allProducts, type Summary } from './listings';

const SIZE = 48;
const categoryOf = (p: Summary) => p.hay.split(' ')[0];

function readSimilar(sku: string): Summary[] | null {
  const all = allProducts();
  const end = `-${sku.toLowerCase()}`;
  const product = all.find((p) => p.slug.endsWith(end) || p.slug === sku.toLowerCase());
  if (!product) return null;
  const pool = all.filter((p) => p.shop === product.shop && p.slug !== product.slug);
  const rank = (p: Summary) => (categoryOf(p) === categoryOf(product) ? 0 : p.brand === product.brand ? 1 : 2);
  return pool
    .map((p, i) => ({ p, i, r: rank(p) }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .slice(0, SIZE)
    .map(({ p }) => p);
}

/** readSimilar, read once per request (React cache). */
export const getSimilar = cache(readSimilar);
