import CollectionCarousel from '@/components/home/collection-carousel';
import GetTheLookCarousel from '@/components/home/get-the-look-carousel';
import { InterestsPicker } from '@/components/home/kids-interests';
import ProductCarousel from '@/components/home/product-carousel';
import Showstopper from '@/components/home/showstopper';
import StoryCarousel from '@/components/home/story-carousel';
import TileFrame from '@/components/home/tile-frame';
import { keyed } from '@/lib/utils/keyed';
import BrandLinks from './brand-links';
import CollectionGallery from './collection-gallery';
import FactCards from './fact-cards';
import HeroBlock from './hero-block';
import Highlight from './highlight';
import ImmersiveStory from './immersive-story';
import LinkChips from './link-chips';
import OpeningBanner from './opening-banner';
import PanelCards from './panel-cards';
import { picturesOf } from './pictures';
import ProductGrid from './product-grid';
import SeasonCarousel from './season-carousel';
import StoryGrid from './story-grid';
import StoryMosaic from './story-mosaic';
import SubscribePanel from './subscribe-panel';
import TextBlock from './text-block';
import type { LandingBlock, LandingContent } from './types';

const A_ROW = 4;

type Base = { entityId: string; hints: string; frame: LandingBlock['frame'] };

function CollectionCards({
  block,
  base,
}: {
  block: Extract<LandingBlock, { type: 'collection-card-carousel' }>;
  base: Base;
}) {
  if (block.look === 'panels')
    return (
      <TileFrame frame={block.frame}>
        <PanelCards title={block.title} subtitle={block.subtitle} cards={block.cards} />
      </TileFrame>
    );
  if (block.cards.length < A_ROW) return <CollectionGallery block={{ ...block, type: 'collection-gallery' }} />;
  return (
    <div className={block.logos ? 'logo-cards' : undefined}>
      <CollectionCarousel tile={{ ...base, ...block }} />
    </div>
  );
}

function Block({
  block,
  opens,
  nth,
  storyPages,
  heading,
  pictures,
}: {
  block: LandingBlock;
  opens: boolean;
  nth: number;
  storyPages: number;
  heading: LandingContent['heading'];
  pictures: string[];
}) {
  const { frame } = block;
  const base = { entityId: frame.entityId, hints: frame.hints, frame };
  switch (block.type) {
    case 'hero-slider':
      return <HeroBlock block={block} />;
    case 'immersive-story':
      return <ImmersiveStory block={block} heading={opens ? heading : null} />;
    case 'link-chips':
      return <LinkChips block={block} />;
    case 'text':
      return <TextBlock block={block} pictures={opens ? pictures : undefined} />;
    case 'season-carousel':
      return <SeasonCarousel block={block} />;
    case 'collection-gallery':
      return <CollectionGallery block={block} />;
    case 'highlight':
      return <Highlight block={block} flipped={nth % 2 === 1} />;
    case 'product-grid':
      return <ProductGrid block={block} />;
    case 'brand-links':
      return <BrandLinks block={block} />;
    case 'story-mosaic':
      return <StoryMosaic block={block} />;
    case 'story-grid':
      return <StoryGrid block={block} pages={storyPages} />;
    case 'fact-cards':
      return <FactCards block={block} />;
    case 'subscribe':
      return <SubscribePanel title={block.title} text={block.text} />;
    case 'story-carousel':
      return <StoryCarousel tile={{ ...base, ...block }} />;
    case 'product-carousel':
      return <ProductCarousel tile={{ ...base, ...block }} />;
    case 'outfit-carousel':
      return <GetTheLookCarousel tile={{ ...base, ...block, type: 'get-the-look', shop: 'women' }} />;
    case 'style-quiz':
      return <InterestsPicker picker={block} frame={frame} />;
    case 'showstopper':
      if (opens) return <OpeningBanner block={block} />;
      return <Showstopper tile={{ ...base, ...block, subtitle: block.subtitle ?? '' }} />;
    case 'collection-card-carousel':
      return <CollectionCards block={block} base={base} />;
    case 'empty':
      return null;
  }
}

/** A landing page's blocks, top to bottom. `storyPages`: how many pages of cards its story grid shows. */
export default function LandingBlocks({
  blocks,
  heading = null,
  storyPages = 1,
}: {
  blocks: LandingBlock[];
  heading?: LandingContent['heading'];
  storyPages?: number;
}) {
  const before: Partial<Record<LandingBlock['type'], number>> = {};
  const pictures = picturesOf(blocks);
  return keyed(blocks, (block) => block.type).map(({ key, item: block }, i) => {
    const nth = before[block.type] ?? 0;
    before[block.type] = nth + 1;
    return (
      <Block
        key={key}
        block={block}
        opens={i === 0}
        nth={nth}
        storyPages={storyPages}
        heading={heading}
        pictures={pictures}
      />
    );
  });
}
