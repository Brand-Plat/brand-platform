import CategoryLink from '@/components/listing/category-link';
import PillText from '@/components/ui/pill-text';
import ProductCard from '@/components/ui/product-card';
import ScrollCarousel from '@/components/ui/scroll-carousel';
import type { Tile } from '@/lib/data/listings';
import { cardOf } from './card-of';

/** In place of a listing's grid when nothing matches its filters: the way back to all of it, and products from there. */
export default function NoResults({ reset, others }: { reset: string; others: Tile[] }) {
  return (
    <>
      <div className="catalog-empty">
        <p className="section-title">No items to show with these filters</p>
        <p>Reset them to see more</p>
        <CategoryLink className="pill pill--plain" href={reset} stay>
          <PillText>Reset filters</PillText>
        </CategoryLink>
      </div>
      {others.length > 0 && (
        <section className="catalog-others" aria-label="Have a look around the shop">
          <h2 className="section-title">Have a look around the shop</h2>
          <ScrollCarousel
            label="the carousel of products"
            items={others.map((tile) => ({ key: tile.slug, node: <ProductCard product={cardOf(tile)} /> }))}
          />
        </section>
      )}
    </>
  );
}
