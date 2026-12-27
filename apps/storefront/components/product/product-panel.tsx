import { formatMoney } from '@repo/contracts/money';
import { Icon } from '@/components/icons/icon';
import ColourCarousel, { ColourName } from '@/components/product/colour-carousel';
import { FREE_FROM } from '@/components/product/dialogs/delivery';
import MatchingItems from '@/components/product/matching-items';
import { Notice, SizeNote } from '@/components/product/notice';
import ProductAccordion from '@/components/product/product-accordion';
import ProductBuyBox from '@/components/product/product-buy-box';
import { Facts, StandardStory } from '@/components/product/product-facts';
import ProductGlance from '@/components/product/product-glance';
import StandardGemLink from '@/components/product/standard-gem-link';
import FollowPill from '@/components/ui/follow-pill';
import Was from '@/components/ui/was';
import { siteHref } from '@/lib/data/links';
import { firstDelivery } from '@/lib/utils/dates';
import type { ProductPageData } from './types';

export const isSoldOut = ({ sizes }: Pick<ProductPageData, 'sizes'>) =>
  sizes.length > 0 && sizes.every((size) => !size.available);

/** The way back to the kind of thing this is: over the picture on phones, in the panel on wider screens. */
export function CategoryLink({ category, className }: { category: ProductPageData['category']; className: string }) {
  if (!category) return null;
  return (
    <a className={className} href={siteHref(category.href)}>
      <Icon name="arrowLeft" size="m" />
      {category.name}
    </a>
  );
}

function PanelPrice({ price }: Pick<ProductPageData, 'price'>) {
  return (
    <div className="panel-price">
      {price.original && price.discount && <p className="panel-price__off">{price.discount}</p>}
      <p>
        <strong className={price.original ? 'panel-price__sale' : undefined}>
          {price.from && !price.original && 'From '}
          {price.current}
        </strong>
        {price.original && (
          <s>
            <Was />
            {price.original}
          </s>
        )}
        <small>VAT included</small>
      </p>
    </div>
  );
}

function Delivery({ price }: { price: string }) {
  const free = Number(price.replace(/[^0-9]/g, '')) >= FREE_FROM;
  return (
    <section className="product-delivery" aria-label="Delivery">
      <div>
        <Icon name="delivery" />
        <p>
          <strong>Delivery in Addis Ababa</strong>
          From {firstDelivery()}
        </p>
        <span>{free ? 'Free' : 'From Br 150'}</span>
      </div>
      {!free && (
        <button type="button" className="text-link" aria-haspopup="dialog" data-dialog="delivery">
          Free from {formatMoney(FREE_FROM * 100)}*
        </button>
      )}
      <div>
        <Icon name="returns" />
        <p>14-day return policy</p>
      </div>
      <div>
        <Icon name="tick" />
        <p>
          Checked and sold{' '}
          <button type="button" className="text-link" aria-haspopup="dialog" data-dialog="seller">
            by Brand
          </button>
        </p>
      </div>
    </section>
  );
}

function Folds({ product }: { product: ProductPageData }) {
  return (
    <div className="folds">
      {product.accordions.map(({ id, title, groups }) => (
        <ProductAccordion key={id} id={id} title={title}>
          <Facts groups={groups} />
          {id === 'details' && (
            <button
              className="product-link product-link--quiet"
              type="button"
              aria-haspopup="dialog"
              data-dialog="manufacturing"
            >
              View manufacturing details
            </button>
          )}
          {id === 'size_fit' && product.sizeGuide && product.sizes.length > 1 && (
            <button
              className="wide-button wide-button--outline folds__guide"
              type="button"
              aria-haspopup="dialog"
              data-dialog="size-guide"
            >
              Open size guide
            </button>
          )}
        </ProductAccordion>
      ))}
      {product.standardTitle && product.standard && (
        <ProductAccordion id="standard" title={product.standardTitle}>
          <StandardStory standard={product.standard} />
        </ProductAccordion>
      )}
      <div className="folds__brand">
        <h2>{product.brand.name}</h2>
        <FollowPill name={product.brand.name} kind="brand" />
      </div>
    </div>
  );
}

/** Beside the pictures: what it is, what it costs, choosing and buying it, and its details. */
export default function ProductPanel({ product }: { product: ProductPageData }) {
  const { brand, colour, colours, distinction, matching, atAGlance } = product;
  const soldOut = isSoldOut(product);
  return (
    <div className="product-panel">
      <div className="product-panel__title">
        <CategoryLink category={product.category} className="panel-category" />
        <h1>
          <a href={brand.href ? siteHref(brand.href) : undefined}>{brand.name}</a>
          <span>{product.name}</span>
        </h1>
        <PanelPrice price={product.price} />
        {colour && colours && colours.length > 1 ? (
          <ColourCarousel
            current={colour}
            colours={colours
              .map((c) => ({ ...c, href: c.href && siteHref(c.href) }))
              .sort((a, b) => a.name.localeCompare(b.name))}
          />
        ) : (
          colour && (
            <div className="colours">
              <ColourName name={colour} />
            </div>
          )
        )}
      </div>
      <div className="product-panel__buy">
        {!soldOut && (
          <SizeNote advice={product.sizeAdvice} recommendation={product.sizeRecommendation} guide={product.sizeGuide} />
        )}
        <ProductBuyBox sizes={product.sizes} href={`/${product.slug}.html`} />
        {product.highlights.map((text) => (
          <Notice key={text} icon="star">
            {text}
          </Notice>
        ))}
      </div>
      {distinction && (
        <div className="distinction">
          <p className="distinction__title">
            <Icon name="leaf" size="m" />
            {distinction.title}
          </p>
          <p>{distinction.text}</p>
          {distinction.cta && <StandardGemLink label={distinction.cta} />}
        </div>
      )}
      {!soldOut && <Delivery price={product.price.current} />}
      {matching && matching.items.length > 0 && (
        <MatchingItems
          set={{ ...matching, items: matching.items.map((item) => ({ ...item, href: siteHref(item.href) })) }}
        />
      )}
      {atAGlance && atAGlance.length > 0 && <ProductGlance items={atAGlance} />}
      <Folds product={product} />
      <div className="product-panel__end">
        <button className="report-link" type="button" aria-haspopup="dialog" data-dialog="report">
          <Icon name="flag" />
          Report a problem
        </button>
        {product.reviews && (
          <>
            <button
              className="wide-button wide-button--outline"
              type="button"
              aria-haspopup="dialog"
              data-dialog="reviews"
            >
              All reviews
            </button>
            <button
              className="product-link product-link--quiet"
              type="button"
              aria-haspopup="dialog"
              data-dialog="ratings"
            >
              About ratings and reviews
            </button>
          </>
        )}
      </div>
    </div>
  );
}
