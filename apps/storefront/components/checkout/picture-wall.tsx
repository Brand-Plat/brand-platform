import type { CSSProperties } from 'react';
import { keyed, upTo } from '@/lib/utils/keyed';

/** One of the wall's products: its picture on white and the picture's shape (width over height). */
export type WallProduct = { href: string; brand: string; price: string; image: string; ratio: number };

const COLUMNS = 3;

export default function PictureWall({ products }: { products: WallProduct[] }) {
  return (
    <div className="wall" aria-hidden="true">
      {upTo(COLUMNS).map((column) => {
        const own = products.filter((_, i) => i % COLUMNS === column);
        return (
          <div key={column} className="wall__column">
            {keyed([...own, ...own], (product) => product.href).map(
              ({ key, item: { href, brand, price, image, ratio } }) => (
                <a key={key} className="wall__card" href={href} tabIndex={-1} draggable={false}>
                  <img src={image} alt="" draggable={false} style={{ '--ratio': ratio } as CSSProperties} />
                  <span>{brand}</span>
                  <span>{price}</span>
                </a>
              ),
            )}
          </div>
        );
      })}
    </div>
  );
}
