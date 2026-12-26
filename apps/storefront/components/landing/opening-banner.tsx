import TileFrame from '@/components/home/tile-frame';
import ArrowRightIcon from '@/components/icons/arrow-right-icon';
import PageHero from '@/components/ui/page-hero';
import PillText from '@/components/ui/pill-text';
import ProductCard from '@/components/ui/product-card';
import ScrollCarousel from '@/components/ui/scroll-carousel';
import { buttonText } from '@/lib/data/button-text';
import type { LandingBlock } from './types';

type Block = Extract<LandingBlock, { type: 'showstopper' }>;

export default function OpeningBanner({ block }: { block: Block }) {
  const cta = /\bNO_CTA\b/.test(block.frame.hints) ? null : block.cta;
  const image =
    block.image ??
    (block.video
      ? { alt: block.title, wide: block.video.poster, narrow: block.video.mobilePoster ?? block.video.poster }
      : null);
  return (
    <TileFrame frame={block.frame}>
      <PageHero
        title={block.title}
        line={block.subtitle}
        text={block.description}
        image={image}
        action={
          cta && (
            <a className="pill" href={block.href} aria-label={`${cta}, ${block.title}`}>
              <PillText>{buttonText(cta)}</PillText>
              <span className="pill__arrow">
                <ArrowRightIcon />
              </span>
            </a>
          )
        }
      />
      {block.products.length > 0 && (
        <div className="opening-products">
          <ScrollCarousel
            label="a carousel of items"
            items={block.products.map((product, i) => ({
              key: `${product.sku}-${i}`,
              node: <ProductCard product={product} />,
            }))}
          />
        </div>
      )}
    </TileFrame>
  );
}
