import type { CSSProperties } from 'react';
import BiteLink from '@/components/home/bite-link';
import BrandBanner from '@/components/home/brand-banner';
import type { Product } from '@/components/home/types';
import CarouselHeading from '@/components/ui/carousel-heading';
import { ImmersiveVideo } from '@/components/ui/landing-video';
import ProductCard from '@/components/ui/product-card';
import ScrollCarousel from '@/components/ui/scroll-carousel';
import { atWidth } from '@/lib/utils/picture';
import { rowHref } from '@/lib/utils/row-link';
import type { ExploreRow } from './explore-page';

/**
 * How a collection's row is laid out; the page takes turns, so neighbours differ.
 * banner: the home page's banner, one photo behind three cards, above the products.
 * lookbook: a heading, then the photo as the first, double-width card of the products.
 * Without a photo it is a heading and the products.
 */
export type RowLook = { kind: 'banner' } | { kind: 'lookbook' };

const plain = (s: string | null | undefined) => (s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

function wordsOf(row: { title: string; subtitle: string | null }, text: string | null | undefined, brand: string) {
  if (row.subtitle && plain(row.title) === plain(brand)) return { title: row.subtitle, line: text ?? null, text: null };
  if (plain(row.subtitle) === plain(brand)) return { title: row.title, line: text ?? null, text: null };
  return { title: row.title, line: row.subtitle, text: text ?? null };
}

type Shown = {
  banner: Extract<ExploreRow, { kind: 'products' }>['banner'];
  image: NonNullable<Shown['banner']['image']>;
  words: ReturnType<typeof wordsOf>;
  cta: string | null;
};

function RowBanner({ banner, image, words, cta, href }: Shown & { href: string }) {
  return (
    <>
      <BrandBanner
        id={banner.id ?? undefined}
        href={href}
        title={words.title}
        subtitle={words.line}
        description={words.text}
        cta={cta}
        image={{ alt: image.alt, wide: atWidth(image.wide, 1386), narrow: atWidth(image.narrow, 800) }}
        lowLogo={banner.lowLogo}
        text={banner.text}
        words={banner.words}
        focus={banner.focus}
        phoneFocus={banner.phoneFocus}
        zoom={banner.zoom}
      />
      <div className="brand-row__words">
        <h2 className="section-title">{words.title}</h2>
        {words.line && <p className="section-heading__line">{words.line}</p>}
      </div>
    </>
  );
}

function LookbookPhoto({ banner, image, words, cta, href }: Shown & { href: string | null }) {
  const picture = <img src={atWidth(image.narrow, 800)} alt={image.alt} loading="lazy" />;
  const className = `bitten lookbook__photo${banner.lowLogo ? ' has-low-logo' : ''}`;
  const style = { '--focus': banner.focus } as CSSProperties;
  if (!href)
    return (
      <div className={className} style={style}>
        <div className="banner__cover">{picture}</div>
      </div>
    );
  return (
    <div className={className} style={style}>
      {/* biome-ignore lint/a11y/useAnchorContent: a repeat for the mouse; the BiteLink below leads to the same address by keyboard and screen reader. */}
      <a href={href} tabIndex={-1} aria-hidden="true" className="banner__cover">
        {picture}
      </a>
      <BiteLink href={href} cta={cta} title={words.title} left />
    </div>
  );
}

export function ProductsRow({
  row,
  look,
  brand,
}: {
  row: Extract<ExploreRow, { kind: 'products' }>;
  look: RowLook;
  brand: string;
}) {
  const { banner } = row;
  const words = wordsOf(banner, banner.description, brand);
  const href = rowHref(banner);
  const cta = href ? (banner.cta?.text ?? 'Shop now') : null;
  const products = row.products.map((product, i) => ({
    key: `${product.sku}-${i}`,
    node: <ProductCard product={product as Product} />,
    className: undefined as string | undefined,
  }));
  if (banner.image && look.kind === 'banner' && href)
    return (
      <section className="brand-row" aria-label={words.title}>
        <RowBanner banner={banner} image={banner.image} words={words} cta={cta} href={href} />
        {products.length > 0 && <ScrollCarousel label="a carousel of items" items={products} />}
      </section>
    );

  const items = banner.image
    ? [
        {
          key: 'campaign',
          className: 'lookbook__lead',
          node: <LookbookPhoto banner={banner} image={banner.image} words={words} cta={cta} href={href} />,
        },
        ...products,
      ]
    : products;
  return (
    <section className="brand-row" id={banner.id ?? undefined} aria-label={words.title}>
      <CarouselHeading
        title={words.title}
        subtitle={
          [words.line, words.text]
            .filter(Boolean)
            .join('. ')
            .replace(/([.!?])\. /g, '$1 ') || null
        }
        cta={!banner.image && href && cta ? { text: cta, href } : null}
      />
      <ScrollCarousel label="a carousel of items" items={items} />
    </section>
  );
}

/** A story: its words on a colour, its video in the card beside them. */
export function StoryRow({
  row,
  flipped,
  brand,
}: {
  row: Extract<ExploreRow, { kind: 'story' }>;
  flipped: boolean;
  brand: string;
}) {
  const words = wordsOf(row, row.text, brand);
  return (
    <section className={`brand-row brand-story${flipped ? ' is-flipped' : ''}`} aria-label={words.title}>
      <div className="brand-story__card bitten">
        {/* biome-ignore lint/a11y/useAnchorContent: a repeat for the mouse; the BiteLink below leads to the same address by keyboard and screen reader. */}
        <a href={row.href} tabIndex={-1} aria-hidden="true" className="banner__cover" />
        <div className="brand-story__words">
          <h2>{words.title}</h2>
          {words.line && <p>{words.line}</p>}
          {words.text && <p>{words.text}</p>}
        </div>
        <BiteLink href={row.href} cta={row.cta} title={words.title} />
      </div>
      <div className="brand-story__video">
        {row.stream ? (
          <ImmersiveVideo src={row.stream} poster={row.image.src} />
        ) : (
          <img src={row.image.src} alt={row.image.alt} loading="lazy" />
        )}
      </div>
    </section>
  );
}
