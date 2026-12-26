import ScrollCarousel from '@/components/ui/scroll-carousel';
import BoardFolderCard from './board-folder-card';
import type { CollectionCard as CollectionCardData } from './types';

/** A row of boards, each a numbered folder. */
export default function BoardsBrandTrack({ cards }: { cards: CollectionCardData[] }) {
  return (
    <ScrollCarousel
      label="the carousel"
      listClassName="brand-boards-track"
      itemClassName="brand-boards-item"
      items={cards.map((card, i) => ({
        key: `${i}-${card.href}`,
        node: (
          <BoardFolderCard
            href={card.href}
            entityId={card.entityId}
            title={card.title}
            subtitle={card.subtitle || 'Curated edit'}
            count={String(i + 1).padStart(2, '0')}
            countLabel="Board"
            meta="Explore"
            cover={card.image.src}
            coverAlt={card.image.alt}
          />
        ),
      }))}
    />
  );
}
