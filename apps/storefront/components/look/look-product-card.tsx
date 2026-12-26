import HeartIcon from '@/components/icons/heart-icon';
import { Icon } from '@/components/icons/icon';
import Was from '@/components/ui/was';
import type { LookProduct } from './types';

const TONES = { deal: 'is-sale', dark: 'is-dark', neutral: undefined };

export default function LookProductCard({ product, href, id }: { product: LookProduct; href: string; id: string }) {
  const { price } = product;
  return (
    <article className="look-product">
      <a
        className="look-product__picture"
        href={href}
        aria-describedby={id}
        aria-label={`${product.brand} ${product.name}`}
      >
        {product.image && <img draggable={false} alt={product.alt} src={product.image} />}
      </a>
      <a className="look-product__words" tabIndex={-1} href={href} id={id}>
        <h2>{product.brand}</h2>
        <p>{product.name}</p>
        <p className="look-product__price">
          {price.from && <span>From</span>}
          <span className={price.sale ? 'is-sale' : undefined}>{price.current}</span>
          {price.original && (
            <s>
              <Was />
              {price.original}
            </s>
          )}
        </p>
        {product.flags.length > 0 && (
          <span className="look-product__flags">
            {product.flags.map((flag) => (
              <span key={flag.text} className={TONES[flag.tone]}>
                {flag.text}
              </span>
            ))}
          </span>
        )}
        {product.benefit && (
          <span className="look-product__benefit">
            <Icon name="delivery" />
            {product.benefit}
          </span>
        )}
      </a>
      <button className="look-product__heart" type="button" aria-label="Add to favourites">
        <HeartIcon />
      </button>
    </article>
  );
}
