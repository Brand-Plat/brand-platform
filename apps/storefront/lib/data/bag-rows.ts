import 'server-only';
import { cache } from 'react';
import type { WallProduct } from '@/components/checkout/picture-wall';
import type { Product } from '@/components/home/types';
import { isFashion, pickProducts, toCard } from '@/lib/data/collections';
import { allProducts } from '@/lib/data/listings';
import type { Shop } from '@/lib/utils/shop';
import walls from '@/seed/bag-wall.json';

const ROW = 14;
/** What counts as a treat, in birr. */
export const TREAT = 5000;
function wallOf(shop: 'women' | 'men'): WallProduct[] {
  const all = new Map(allProducts().map((p) => [p.slug, p]));
  return walls[shop].flatMap(({ slug, image, ratio }) => {
    const p = all.get(slug);
    return p
      ? [
          {
            href: p.href,
            brand: p.brand,
            price: p.price
              .filter((x) => !x.strike)
              .map((x) => x.text)
              .join(' '),
            image,
            ratio,
          },
        ]
      : [];
  });
}

export type BagRows = { picked: Product[]; treats: Product[]; wall: WallProduct[] };

export const getBagRows = cache((shop: Shop): BagRows => {
  const of = shop === 'men' ? 'men' : 'women';
  const all = allProducts();
  const picked = pickProducts('bag', '', of, all.length).filter(isFashion).slice(0, ROW);
  const treats = pickProducts('treats', '', of, all.length)
    .filter((p) => isFashion(p) && p.amount > 0 && p.amount < TREAT && !picked.includes(p))
    .slice(0, ROW);
  return { picked: picked.map(toCard), treats: treats.map(toCard), wall: wallOf(of) };
});
