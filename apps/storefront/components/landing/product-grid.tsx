import TileFrame from '@/components/home/tile-frame';
import CarouselHeading from '@/components/ui/carousel-heading';
import ProductCard from '@/components/ui/product-card';
import { keyed } from '@/lib/utils/keyed';
import type { LandingBlock } from './types';

type Block = Extract<LandingBlock, { type: 'product-grid' }>;

export default function ProductGrid({ block }: { block: Block }) {
  return (
    <TileFrame frame={block.frame}>
      {block.title && <CarouselHeading title={block.title} subtitle={block.subtitle} info={false} />}
      <ul className="landing-grid landing-grid--products" role="list">
        {keyed(block.products, (product) => product.sku).map(({ key, item: product }) => (
          <li key={key}>
            {product.label && <p className="landing-grid__date">{product.label}</p>}
            <ProductCard product={product} forSale={block.hearts} />
          </li>
        ))}
      </ul>
    </TileFrame>
  );
}
