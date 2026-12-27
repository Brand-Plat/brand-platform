import BiteLink from '@/components/home/bite-link';
import TileFrame from '@/components/home/tile-frame';
import InfoIcon from '@/components/icons/info-icon';
import FollowPill from '@/components/ui/follow-pill';
import { HighlightVideo } from '@/components/ui/landing-video';
import ProductCard from '@/components/ui/product-card';
import ScrollCarousel from '@/components/ui/scroll-carousel';
import type { LandingBlock } from './types';

type Block = Extract<LandingBlock, { type: 'highlight' }>;

function Media({
  block,
  href,
  title,
  repeats,
}: {
  block: Block;
  href: string | null;
  title: string;
  repeats: boolean;
}) {
  if (block.video) return <HighlightVideo src={block.video.src} poster={block.video.poster} />;
  const picture = block.image && <img draggable="false" alt={block.image.alt} src={block.image.src} loading="lazy" />;
  if (!href) return picture;
  return (
    <a href={href} {...(repeats ? { tabIndex: -1, 'aria-hidden': true } : { 'aria-label': title })}>
      {picture}
    </a>
  );
}

export default function Highlight({ block, flipped = false }: { block: Block; flipped?: boolean }) {
  const title = block.title || block.products[0]?.brand || 'Shop the edit';
  // biome-ignore lint/style/useNamingConvention: JSX takes a lowercase name for an HTML tag, so an element chosen at run time needs a capital.
  const Heading = block.opens ? 'h1' : 'h2';
  const href = block.href ?? block.cta?.href ?? null;
  const cta = block.cta ?? (href ? { text: 'Shop now', href } : null);
  const media = ['highlight__media bitten', block.logos && 'is-logos', block.parallax && !block.video && 'drifting'];
  return (
    <TileFrame frame={block.frame}>
      <section className={`highlight${flipped ? ' highlight--flipped' : ''}`}>
        <div className={media.filter(Boolean).join(' ')}>
          <Media block={block} href={href} title={title} repeats={cta?.href === href} />
          {cta && <BiteLink href={cta.href} cta={cta.text} title={title} />}
        </div>
        <div className="highlight__side">
          <div className="highlight__words">
            <button
              type="button"
              aria-haspopup="dialog"
              aria-expanded="false"
              aria-label="How recommendations work"
              className="section-heading__info"
            >
              <InfoIcon />
            </button>
            <Heading className="display">
              {title}
              {block.subtitle && <span>{block.subtitle}</span>}
            </Heading>
            {block.description && <p>{block.description}</p>}
            {block.follow && <FollowPill name={block.follow} kind="brand" />}
          </div>
          {block.products.length > 0 && (
            <ScrollCarousel
              label="a carousel of items"
              className="highlight__products"
              items={block.products.map((product, i) => ({
                key: `${product.sku}-${i}`,
                node: <ProductCard product={product} />,
              }))}
            />
          )}
        </div>
      </section>
    </TileFrame>
  );
}
