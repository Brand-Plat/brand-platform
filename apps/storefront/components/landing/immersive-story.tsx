import BrandBanner from '@/components/home/brand-banner';
import TileFrame from '@/components/home/tile-frame';
import type { LandingBlock } from './types';

type Block = Extract<LandingBlock, { type: 'immersive-story' }>;

const NEXT = 'explore';

export default function ImmersiveStory({
  block,
  heading,
}: {
  block: Block;
  heading?: { text: string; subtitle?: string } | null | undefined;
}) {
  const { image, desktop, mobile } = block;
  const cut = desktop ?? mobile;
  const own = block.heading;
  const title = own?.title ?? heading?.text ?? '';
  const href = block.link?.href ?? block.href ?? null;
  return (
    <TileFrame frame={block.frame}>
      <BrandBanner
        tall
        info={false}
        level={heading ? 'h1' : 'h2'}
        title={title}
        subtitle={own ? own.subtitle : heading?.subtitle}
        href={href ?? `#${NEXT}`}
        cta={href ? (block.link?.text ?? 'Discover') : 'Explore'}
        text={block.text}
        words={block.words}
        image={image && { alt: image.alt, wide: image.wide ?? image.src, narrow: image.src }}
        video={cut && { ...cut, mobileSrc: mobile?.src, mobilePoster: mobile?.poster }}
      />
      {!href && <span id={NEXT} />}
    </TileFrame>
  );
}
