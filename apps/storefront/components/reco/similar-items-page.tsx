import '@/styles/similar-items.css';
import type { Product } from '@/components/home/types';
import InfoIcon from '@/components/icons/info-icon';
import ProductCard from '@/components/ui/product-card';
import type { RecoCard } from '@/lib/data/reco-sections';

const asProduct = ({ slug, href, brand, name, image, flags, price }: RecoCard): Product => ({
  sku: slug,
  href,
  brand,
  name,
  image: { alt: image?.alt ?? '', small: image?.src ?? '' },
  flags,
  price: price.map(({ text, sale, strike }) => ({ text, sale: !!sale, strike: !!strike })),
  benefit: null,
});

/**
 * Products under one heading: what's similar to a board's item
 * ("/reco-catalog/<SKU>/"), or all of a home page's carousel under its own
 * title ("/reco-catalog/self/…").
 */
export default function SimilarItemsPage({
  products,
  title = 'Similar items',
  subtitle = 'How about these?',
}: {
  products: RecoCard[];
  title?: string;
  subtitle?: string;
}) {
  return (
    <main id="main-content" tabIndex={-1} className="similar">
      <header className="similar__head">
        <h1 data-testid="reco-catalog-heading">
          {title}
          <span>{subtitle}</span>
        </h1>
        <span data-testid="reco-visibility-info">
          <button type="button" className="round-button" aria-haspopup="dialog" aria-label="How recommendations work">
            <InfoIcon />
          </button>
        </span>
      </header>
      <ul className="similar__list" role="list">
        {products.map((product) => (
          <li key={product.slug}>
            <ProductCard product={asProduct(product)} />
          </li>
        ))}
      </ul>
    </main>
  );
}
