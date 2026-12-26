import type { ReactNode } from 'react';
import CarouselHeading from '@/components/ui/carousel-heading';
import CollectionCard from '@/components/ui/collection-card';
import ScrollCarousel from '@/components/ui/scroll-carousel';
import BoardsBrandTrack from './boards-brand-track';
import TileFrame from './tile-frame';
import TrendCards from './trend-cards';
import type { CollectionCarouselTile } from './types';

const isTrends = ({ entityId, title }: CollectionCarouselTile) =>
  entityId === 'ern:collection:pcc:by-trends' || title === 'Gaze into the future';
const isBoards = ({ folders, title }: CollectionCarouselTile) => folders || title === 'Boards to get lost in';

/** A row of collections: trends that open under the pointer, boards as folders, or photo cards. */
export default function CollectionCarousel({ tile }: { tile: CollectionCarouselTile }) {
  const photos = (className?: string) => (
    <ScrollCarousel
      label="a carousel of items"
      className={className}
      items={tile.cards.map((card, i) => ({
        key: `${i}-${card.href}`,
        node: <CollectionCard card={card} landscape={tile.type === 'popular-collection-carousel'} />,
      }))}
    />
  );
  const heading = <CarouselHeading title={tile.title} subtitle={tile.subtitle} cta={tile.cta} />;
  let row: ReactNode;
  if (tile.wide)
    row = (
      <>
        <CarouselHeading title={tile.title} subtitle={null} info={false} />
        {photos('carousel--three')}
      </>
    );
  else if (isTrends(tile))
    row = (
      <>
        {heading}
        <TrendCards cards={tile.cards} />
      </>
    );
  else if (isBoards(tile))
    row = (
      <div className="brand-boards-section">
        {heading}
        <BoardsBrandTrack cards={tile.cards} />
      </div>
    );
  else
    row = (
      <>
        {heading}
        {photos()}
      </>
    );
  return <TileFrame frame={tile.frame}>{row}</TileFrame>;
}
