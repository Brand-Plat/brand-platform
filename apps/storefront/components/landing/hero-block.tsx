import BrandBanner from '@/components/home/brand-banner';
import TileFrame from '@/components/home/tile-frame';
import { keyed } from '@/lib/utils/keyed';
import HeroSlider from './hero-slider';
import type { HeroSlide, LandingBlock } from './types';

type Block = Extract<LandingBlock, { type: 'hero-slider' }>;

function Slide({ slide }: { slide: HeroSlide }) {
  const { href, image, title, subtitle, cta } = slide;
  const narrow = image?.sources?.find((s) => s.media.includes('max-width'))?.srcSet;
  return (
    <div className="landing-hero">
      <BrandBanner
        tall
        info={false}
        href={href}
        title={title}
        subtitle={subtitle}
        cta={cta}
        text={slide.text}
        words={slide.words}
        focus={slide.focus}
        drifting={slide.parallax}
        image={image ? { alt: image.alt, wide: image.src, narrow: narrow ?? image.src, priority: true } : null}
      />
    </div>
  );
}

export default function HeroBlock({ block }: { block: Block }) {
  const slides = keyed(block.slides, (slide) => slide.title ?? '').map(({ key, item }) => (
    <Slide key={key} slide={item} />
  ));
  return <TileFrame frame={block.frame}>{slides.length > 1 ? <HeroSlider slides={slides} /> : slides}</TileFrame>;
}
