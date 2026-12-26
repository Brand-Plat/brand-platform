import ArrowRightIcon from '@/components/icons/arrow-right-icon';
import CarouselHeading from '@/components/ui/carousel-heading';
import ScrollCarousel from '@/components/ui/scroll-carousel';
import TileFrame from './tile-frame';
import type { OutfitInspirationTile, OutfitStyleCard } from './types';

function StyleCard({ card }: { card: OutfitStyleCard }) {
  return (
    <a className={`style-card${card.kind === 'style-all' ? ' style-card--all' : ''}`} href={card.href}>
      <span className="style-card__photo bitten" data-card-type="media">
        <span className="style-card__collage">
          {card.images.map((src) => (
            <img key={src} src={src} alt="" loading="lazy" draggable={false} />
          ))}
        </span>
        <span className="bite" aria-hidden="true">
          <span className="round">
            <ArrowRightIcon />
          </span>
        </span>
      </span>
      <strong>{card.title}</strong>
      <span>{card.subtitle}</span>
    </a>
  );
}

/** Outfit styles to look through, one card each. */
export default function OutfitInspiration({ tile }: { tile: OutfitInspirationTile }) {
  return (
    <TileFrame>
      <CarouselHeading title={tile.title} subtitle={tile.subtitle} />
      <ScrollCarousel
        label="the carousel"
        items={tile.cards.map((card) => ({ key: card.entityId, node: <StyleCard card={card} /> }))}
      />
    </TileFrame>
  );
}
