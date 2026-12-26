import CarouselHeading from '@/components/ui/carousel-heading';
import CategoryIndex from './category-index';
import TileFrame from './tile-frame';
import type { CategoryCarouselTile } from './types';

export default function CategoryCarousel({ tile }: { tile: CategoryCarouselTile }) {
  const entries = tile.cards.map((card) => {
    const [, name, detail] = card.title.match(/^(.+?) \((.+)\)$/) ?? [null, card.title, null];
    return { name: name ?? card.title, detail, href: card.href, image: card.image };
  });
  return (
    <TileFrame roomy={tile.aboveFold}>
      <CarouselHeading title={tile.title} subtitle={tile.subtitle} info={false} />
      <CategoryIndex entries={entries} />
    </TileFrame>
  );
}
