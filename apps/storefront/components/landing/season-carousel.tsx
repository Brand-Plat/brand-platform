import TileFrame from '@/components/home/tile-frame';
import CarouselHeading from '@/components/ui/carousel-heading';
import CollectionCard from '@/components/ui/collection-card';
import ScrollCarousel from '@/components/ui/scroll-carousel';
import type { LandingBlock } from './types';

type Block = Extract<LandingBlock, { type: 'season-carousel' }>;

export default function SeasonCarousel({ block }: { block: Block }) {
  return (
    <TileFrame frame={block.frame}>
      <div className="season-row">
        <CarouselHeading title={block.title} subtitle={block.subtitle} cta={block.cta} />
        <ScrollCarousel
          label="the carousel"
          items={block.cards.map((card, i) => ({
            key: `${i}-${card.entityId}`,
            node: <CollectionCard card={card} landscape />,
          }))}
        />
      </div>
    </TileFrame>
  );
}
