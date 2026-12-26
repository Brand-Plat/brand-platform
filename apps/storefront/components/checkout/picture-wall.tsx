import type { CSSProperties } from 'react';

/** One of the wall's products: its picture on white and the picture's shape (width over height). */
export type WallProduct = { href: string; brand: string; price: string; image: string; ratio: number };

const COLUMNS = 3;

export default function PictureWall({ products }: { products: WallProduct[] }) {
  return (
    <div className="wall" aria-hidden="true">
      {Array.from({ length: COLUMNS }, (_, c) => {
        const own = products.filter((_, i) => i % COLUMNS === c);
        return (
          <div key={c} className="wall__column">
            {[...own, ...own].map(({ href, brand, price, image, ratio }, i) => (
              <a key={i} className="wall__card" href={href} tabIndex={-1} draggable={false}>
                <img src={image} alt="" draggable={false} style={{ '--ratio': ratio } as CSSProperties} />
                <span>{brand}</span>
                <span>{price}</span>
              </a>
            ))}
          </div>
        );
      })}
    </div>
  );
}
