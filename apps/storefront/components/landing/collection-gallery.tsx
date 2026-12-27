import TileFrame from '@/components/home/tile-frame';
import CarouselHeading from '@/components/ui/carousel-heading';
import CollectionCard from '@/components/ui/collection-card';
import { keyed } from '@/lib/utils/keyed';
import type { LandingBlock } from './types';

type Block = Extract<LandingBlock, { type: 'collection-gallery' }>;

export default function CollectionGallery({ block }: { block: Block }) {
  const count = block.cards.length;
  const across = count % 4 === 0 ? 4 : count % 3 === 0 ? 3 : count % 2 === 0 ? 2 : 4;
  return (
    <TileFrame frame={block.frame}>
      <CarouselHeading title={block.title} subtitle={block.subtitle} info={false} />
      <ul className={`landing-grid${block.logos ? ' logo-cards' : ''}`} role="list" data-across={across}>
        {keyed(block.cards, (card) => card.href).map(({ key, item: card }) => (
          <li key={key}>
            <CollectionCard card={card} />
          </li>
        ))}
      </ul>
    </TileFrame>
  );
}
