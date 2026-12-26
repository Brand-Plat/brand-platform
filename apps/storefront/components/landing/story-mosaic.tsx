import { StoryCard } from '@/components/home/story-carousel';
import TileFrame from '@/components/home/tile-frame';
import CarouselHeading from '@/components/ui/carousel-heading';
import type { LandingBlock } from './types';

type Block = Extract<LandingBlock, { type: 'story-mosaic' }>;

const size = (i: number, count: number) =>
  i % 9 === 0 ? 'is-lead' : count % 9 === 7 && i >= count - 2 ? 'is-wide' : undefined;

export default function StoryMosaic({ block }: { block: Block }) {
  return (
    <TileFrame frame={block.frame}>
      {block.title && <CarouselHeading title={block.title} subtitle="Stories worth a second look" info={false} />}
      <ul className="mosaic" role="list">
        {block.stories.map((story, i) => (
          <li key={story.entityId} className={size(i, block.stories.length)}>
            <StoryCard story={story} tileId={block.frame.entityId || 'ern:collection:chb:mosaic'} />
          </li>
        ))}
      </ul>
    </TileFrame>
  );
}
