import { keyed } from '@/lib/utils/keyed';
import '@/styles/article.css';
import type { ReactNode } from 'react';
import BiteLink from '@/components/home/bite-link';
import type { Product } from '@/components/home/types';
import ArrowRightIcon from '@/components/icons/arrow-right-icon';
import InfoIcon from '@/components/icons/info-icon';
import SubscribePanel from '@/components/landing/subscribe-panel';
import CarouselHeading from '@/components/ui/carousel-heading';
import CollectionCard from '@/components/ui/collection-card';
import FollowPill from '@/components/ui/follow-pill';
import PillText from '@/components/ui/pill-text';
import ProductCard from '@/components/ui/product-card';
import ScrollCarousel from '@/components/ui/scroll-carousel';
import SponsoredInfo from '@/components/ui/sponsored-info';
import type { ReleasePage as Page, ReleaseBlock } from '@/lib/data/types';
import ReleaseMedia from './release-media';

type Of<T extends ReleaseBlock['type']> = Extract<ReleaseBlock, { type: T }>;

const Products = ({ products, className }: { products: Product[]; className?: string }) => (
  <ScrollCarousel
    label="the carousel of products"
    className={className}
    items={products.map((product, i) => ({ key: `${i}-${product.sku}`, node: <ProductCard product={product} /> }))}
  />
);

function Head({ block, brand }: { block: Of<'header'>; brand?: Of<'ribbon'> | undefined }) {
  const { image, video } = block;
  const media: ReactNode = image ? (
    <picture>
      <source srcSet={image.narrow} media="(max-width: 767px)" />
      <img src={image.wide} alt={image.alt} fetchPriority="high" />
    </picture>
  ) : (
    video?.wide && <ReleaseMedia item={{ video: video.wide.src, poster: video.wide.poster }} eager />
  );
  return (
    <header className="article-head">
      {media && (
        <div className="article-head__media bitten">
          {media}
          {brand && (
            <div className="bite">
              <FollowPill name={brand.brand} kind="brand" />
            </div>
          )}
        </div>
      )}
      <div className="article-head__words">
        <h1 className="display">
          {block.title}
          {block.subtitle && <span>{block.subtitle}</span>}
        </h1>
        <div>
          {block.intro && <p>{block.intro}</p>}
          <p className="article-head__facts">
            {brand && <a href={brand.href}>{brand.brand}</a>}
            {block.by && <span>By {block.by}</span>}
            {block.date && <span>{block.date}</span>}
            {block.length && <span>{block.length}</span>}
            {block.sponsored && <SponsoredInfo sponsor={brand?.brand}>Sponsored</SponsoredInfo>}
          </p>
        </div>
      </div>
    </header>
  );
}

function Highlight({ block, flipped }: { block: Of<'highlight'>; flipped: boolean }) {
  return (
    <section className={`highlight${flipped ? ' highlight--flipped' : ''}`}>
      {block.item && (
        <div className="highlight__media bitten">
          <ReleaseMedia item={block.item} />
        </div>
      )}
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
          <h2 className="section-title">{block.title}</h2>
          <p>{block.text}</p>
        </div>
        {block.products.length > 0 && <Products products={block.products} className="highlight__products" />}
      </div>
    </section>
  );
}

function Brand({ block }: { block: Of<'brand'> }) {
  return (
    <section className="article-brand">
      {block.image && (
        <div className="bitten">
          <img src={block.image.src} alt={block.image.alt} loading="lazy" />
          <BiteLink href={block.href} cta="Discover more" title={block.title} />
        </div>
      )}
      <div>
        <h2 className="section-title">{block.title}</h2>
        <p>{block.text}</p>
        {!block.image && (
          <a className="pill" href={block.href}>
            <PillText>Discover</PillText>
            <span className="pill__arrow">
              <ArrowRightIcon />
            </span>
          </a>
        )}
      </div>
    </section>
  );
}

const Picks = ({ picks }: { picks: Of<'pick'>[] }) => (
  <ul className="article-picks" role="list" data-count={Math.min(picks.length, 3)}>
    {keyed(picks, (pick) => pick.title).map(({ key, item: pick }) => (
      <li key={key}>
        {pick.product && <ProductCard product={pick.product} />}
        <div>
          <h2>{pick.title}</h2>
          <p>{pick.text}</p>
        </div>
      </li>
    ))}
  </ul>
);

function Block({ block, nth }: { block: Exclude<ReleaseBlock, Of<'pick' | 'header' | 'ribbon'>>; nth: number }) {
  switch (block.type) {
    case 'text':
      // biome-ignore lint/security/noDangerouslySetInnerHtml: the article is a content file of the shop, never what a customer or an API sent.
      // biome-ignore lint/style/useNamingConvention: React names __html.
      return <div className="article-text prose" dangerouslySetInnerHTML={{ __html: block.html }} />;
    case 'gallery':
      return (
        <ul className="article-gallery" role="list" data-count={block.items.length}>
          {keyed(block.items, (item) => ('src' in item ? item.src : item.video)).map(({ key, item }) => (
            <li key={key}>
              <ReleaseMedia item={item} />
            </li>
          ))}
        </ul>
      );
    case 'media':
      return (
        <div className={`article-media${block.wide ? ' article-media--wide' : ''}`}>
          <ReleaseMedia item={block.item} />
        </div>
      );
    case 'products':
      return (
        <section>
          <CarouselHeading title={block.title} subtitle="Every piece from this story" cta={block.cta} />
          <Products products={block.products} />
        </section>
      );
    case 'highlight':
      return <Highlight block={block} flipped={nth % 2 === 1} />;
    case 'quote':
      return (
        <blockquote className="article-quote">
          <p className="display">{block.text}</p>
          {block.by && <footer>{block.by}</footer>}
        </blockquote>
      );
    case 'brand':
      return <Brand block={block} />;
    case 'more':
      return (
        <section>
          <CarouselHeading
            title="Discover more stories"
            subtitle="Keep reading"
            cta={{ text: 'Discover more stories', href: '/stories/' }}
            info={false}
          />
          <ScrollCarousel
            label="a carousel of items"
            items={block.stories.map((story, i) => ({
              key: `${i}-${story.href}`,
              node: <CollectionCard card={story} />,
            }))}
          />
        </section>
      );
    case 'subscribe':
      return (
        <SubscribePanel
          title="Stories, served fresh"
          text="Product drops, insider takes and stories through style — straight to your inbox."
        />
      );
  }
}

export default function ReleasePage({ page }: { page: Page }) {
  const brand = page.blocks.find((b) => b.type === 'ribbon');
  const head = page.blocks.find((b) => b.type === 'header');
  const parts: ReactNode[] = [];
  let picks: Of<'pick'>[] = [];
  let highlights = 0;
  keyed(page.blocks, (block) => block.type).forEach(({ key, item: block }, i) => {
    if (block.type === 'pick') picks.push(block);
    if (block.type === 'pick' && page.blocks[i + 1]?.type === 'pick') return;
    if (picks.length) {
      parts.push(<Picks key={`picks-${key}`} picks={picks} />);
      picks = [];
    }
    if (block.type === 'pick' || block.type === 'header' || block.type === 'ribbon') return;
    parts.push(<Block key={key} block={block} nth={block.type === 'highlight' ? highlights++ : 0} />);
  });
  return (
    <main id="main-content" className="article" tabIndex={-1}>
      {head && <Head block={head} brand={brand} />}
      {parts}
    </main>
  );
}
