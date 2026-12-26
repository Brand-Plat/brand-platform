import { StoryCard } from '@/components/home/story-carousel';
import TileFrame from '@/components/home/tile-frame';
import CarouselHeading from '@/components/ui/carousel-heading';
import { getStoryCovers } from '@/lib/data/stories';
import LoadMoreStories from './load-more-stories';
import type { LandingBlock } from './types';

type Block = Extract<LandingBlock, { type: 'story-grid' }>;

export default async function StoryGrid({ block, pages }: { block: Block; pages: number }) {
  const first = block.stories;
  const others = await getStoryCovers(
    first.map((s) => s.entityId.split(':').pop()!),
    Number.MAX_SAFE_INTEGER,
  );
  const total = first.length + others.length;
  const stories = [
    ...first,
    ...others.slice(0, first.length * (pages - 1)).map((s) => ({
      entityId: `ern:short:cfl:${s.id}`,
      title: s.title,
      subtitle: '',
      image: s.image,
      carousel: s.carousel,
    })),
  ];
  const seen = `You have seen ${stories.length} of ${total} Stories`;
  return (
    <TileFrame frame={block.frame}>
      <div data-story-grid="">
        <CarouselHeading title="Every story" subtitle="Keep scrolling, there’s plenty more" info={false} />
        <ul className="story-grid" role="list">
          {stories.map((story) => (
            <li key={story.entityId}>
              <StoryCard
                story={story}
                tileId={
                  'carousel' in story && story.carousel
                    ? `ern:collection:chb:${story.carousel}`
                    : block.frame.entityId || 'ern:collection:chb:grid'
                }
              />
            </li>
          ))}
        </ul>
        <div className="story-grid__more">
          <p role="status">{seen}</p>
          <span aria-hidden="true">
            <span style={{ width: `${(stories.length / total) * 100}%` }} />
          </span>
          {stories.length < total && <LoadMoreStories next={pages + 1} />}
        </div>
      </div>
    </TileFrame>
  );
}
