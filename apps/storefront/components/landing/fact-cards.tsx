import TileFrame from '@/components/home/tile-frame';
import CarouselHeading from '@/components/ui/carousel-heading';
import type { LandingBlock } from './types';

type Block = Extract<LandingBlock, { type: 'fact-cards' }>;

/** Pictures with a name and a sentence about each ("Spotlight on": recycled material, organic material…). */
export default function FactCards({ block }: { block: Block }) {
  return (
    <TileFrame frame={block.frame}>
      <CarouselHeading title={block.title} subtitle={block.subtitle} info={false} />
      <ul className="landing-grid fact-cards" role="list">
        {block.cards.map((card) => (
          <li key={card.title}>
            {card.image && <img src={card.image.src} alt={card.image.alt} loading="lazy" />}
            <h3>{card.title}</h3>
            <p>{card.text}</p>
          </li>
        ))}
      </ul>
    </TileFrame>
  );
}
