import ArrowRightIcon from '@/components/icons/arrow-right-icon';
import InfoIcon from '@/components/icons/info-icon';
import CarouselHeading from '@/components/ui/carousel-heading';
import ScrollCarousel from '@/components/ui/scroll-carousel';
import SponsoredInfo from '@/components/ui/sponsored-info';
import sponsors from '@/seed/stories/sponsors.json';
import TileFrame from './tile-frame';
import type { Story, StoryCarouselTile } from './types';

export function StoryCard({ story, tileId }: { story: Story; tileId: string }) {
  return (
    <div className="story-card">
      {/* biome-ignore lint/a11y/useSemanticElements: it holds a heading and a paragraph, which HTML does not allow in a button; StoryOpener answers its click, Enter and Space. */}
      <div
        role="button"
        tabIndex={0}
        aria-haspopup="dialog"
        className="story-card__open"
        data-scroll-id={`${tileId}__${story.entityId}`}
        aria-label={`${story.title} ${story.subtitle}`.trim() || story.image?.alt}
      >
        <div className="story-card__photo bitten" data-card-type="media">
          {story.video ? (
            <video
              data-testid={`${story.video.width}x${story.video.height}`}
              preload="auto"
              playsInline
              muted
              width={story.video.width}
              height={story.video.height}
              poster={story.video.poster}
              tabIndex={-1}
              controlsList="nodownload"
            />
          ) : (
            story.image && <img draggable="false" alt={story.image.alt} src={story.image.src} loading="lazy" />
          )}
          <div className="bite" aria-hidden="true">
            <span className="round">
              <ArrowRightIcon />
            </span>
          </div>
        </div>
        {story.title && <h3 className="story-card__title">{story.title}</h3>}
        {story.subtitle && <p className="story-card__line">{story.subtitle}</p>}
      </div>
      {story.sponsored && (
        <SponsoredInfo sponsor={(sponsors as Record<string, string>)[story.entityId]}>
          Sponsored <InfoIcon />
        </SponsoredInfo>
      )}
    </div>
  );
}

export default function StoryCarousel({ tile }: { tile: StoryCarouselTile }) {
  return (
    <TileFrame frame={tile.frame}>
      <CarouselHeading title={tile.title} subtitle={tile.subtitle} cta={tile.cta} info={false} />
      <ScrollCarousel
        label="a carousel of items"
        items={tile.stories.map((story) => ({
          key: story.entityId,
          node: <StoryCard story={story} tileId={tile.entityId} />,
        }))}
      />
    </TileFrame>
  );
}
