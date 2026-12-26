import CarouselHeading from '@/components/ui/carousel-heading';
import ProductCard from '@/components/ui/product-card';
import ScrollCarousel from '@/components/ui/scroll-carousel';
import TileFrame from './tile-frame';
import type { ProductCarouselTile } from './types';

/** A row of products picked for the visitor, under its heading. */
export default function ProductCarousel({ tile }: { tile: ProductCarouselTile }) {
  return (
    <TileFrame frame={tile.frame}>
      <CarouselHeading title={tile.title} subtitle={tile.subtitle} cta={tile.cta} />
      <ScrollCarousel
        label="the carousel of products"
        items={tile.products.map((product, i) => ({
          key: `${product.sku}-${i}`,
          node: <ProductCard product={product} />,
        }))}
      />
    </TileFrame>
  );
}
