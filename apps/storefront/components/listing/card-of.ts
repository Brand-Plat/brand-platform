import type { Product } from '@/components/home/types';
import type { Tile } from '@/lib/data/listings';

/** A listing's product as the feed's product cards (and their bag button) take it. */
export const cardOf = (tile: Tile): Product => ({
  sku: tile.slug,
  href: tile.href,
  brand: tile.brand,
  name: tile.name,
  image: { alt: tile.image?.alt ?? `${tile.brand}, ${tile.name}`, small: tile.image?.src ?? '' },
  flags: tile.flags,
  price: tile.price.map((p) => ({ text: p.text, sale: Boolean(p.sale), strike: Boolean(p.strike), accent: p.from })),
  benefit: null,
});
