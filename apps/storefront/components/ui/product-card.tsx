import type { ReactNode } from 'react';
import type { Product } from '@/components/home/types';
import { Icon } from '@/components/icons/icon';
import InfoIcon from '@/components/icons/info-icon';
import CardBag from '@/components/ui/card-bag';
import CardHeart from '@/components/ui/card-heart';
import Flags from '@/components/ui/flags';
import Price from '@/components/ui/price';

const MAX_FLAGS = 2;
const MAX_SIZES = 5;
const SIZES = '(max-width: 767px) 50vw, (max-width: 1280px) 25vw, 292px';

function srcSet({ small, medium, large }: Product['image']): string {
  const at = (width: number) => small.replace(/([?&]imwidth=)\d+/, `$1${width}`);
  const [m, l] = /^https?:.*[?&]imwidth=/.test(small) ? [at(400), at(500)] : [medium, large];
  return `${small} 300w, ${m} 400w, ${l} 500w`;
}

function Picture({ image }: Pick<Product, 'image'>) {
  if (!image.small) return null;
  return (
    <img
      draggable="false"
      alt={image.alt}
      loading="lazy"
      width="300"
      height="433"
      {...(image.medium ? { sizes: SIZES, srcSet: srcSet(image) } : {})}
      src={image.small}
    />
  );
}

function Glance({ hover }: { hover: NonNullable<Product['hover']> }) {
  const sizes = hover.sizes.length > MAX_SIZES ? ['Available in several sizes'] : hover.sizes;
  return (
    <>
      {hover.picture && <img className="product-card__next" alt="" aria-hidden="true" src={hover.picture} />}
      {sizes.length > 0 && (
        <ul className="product-card__sizes" role="list">
          {sizes.map((size) => (
            <li key={size}>{size}</li>
          ))}
        </ul>
      )}
    </>
  );
}

/**
 * A product in a row or a grid: its picture with up to two flags, a heart and
 * the bag button; then brand, name, price and a delivery note.
 * forSale: false for products that aren't out yet, which have neither button.
 * pointing: a grid's card under the pointer (HoverCard).
 * picture: drawn in place of the product's own; children: over it, beside the link.
 */
export default function ProductCard({
  product,
  forSale = true,
  pointing = false,
  picture,
  children,
}: {
  product: Product;
  forSale?: boolean;
  pointing?: boolean;
  picture?: ReactNode;
  children?: ReactNode;
}) {
  const { href, brand, name, benefit } = product;
  const titleId = product.titleId ?? `product-card-${product.sku}`;
  return (
    <div className="with-bag">
      <article className="product-card">
        <a className="product-card__media" href={href} data-card-type="media" aria-labelledby={titleId}>
          {picture ?? <Picture image={product.image} />}
          {pointing && product.hover && <Glance hover={product.hover} />}
          <Flags flags={product.flags.slice(0, MAX_FLAGS)} className="product-card__flags" />
        </a>
        {children}
        {forSale && <CardHeart />}
        <div className="product-card__words">
          {product.sponsored && (
            <button
              className="product-card__sponsored"
              type="button"
              aria-haspopup="dialog"
              aria-label="Sponsored, information"
            >
              Sponsored <InfoIcon />
            </button>
          )}
          <a tabIndex={-1} href={href}>
            <h3 id={titleId} className="product-card__title">
              <strong>{brand}</strong>
              {name && <span>{name}</span>}
            </h3>
            <Price parts={product.price} />
            {benefit && (
              <p className="product-card__note">
                <Icon name="delivery" /> {benefit}
              </p>
            )}
          </a>
        </div>
      </article>
      {forSale && <CardBag product={product} />}
    </div>
  );
}
