import CarouselHeading from '@/components/ui/carousel-heading';
import FollowPill from '@/components/ui/follow-pill';
import ProductCard from '@/components/ui/product-card';
import ScrollCarousel from '@/components/ui/scroll-carousel';
import BiteLink from './bite-link';
import BrandBanner, { BannerPicture } from './brand-banner';
import CutoutBanner from './cutout-banner';
import TileFrame from './tile-frame';
import type { ShowstopperTile } from './types';

/**
 * How a showstopper is laid out; the page picks looks so neighbours differ.
 * banner: one photo behind three cards, above a row of products.
 * lookbook: a heading, then the campaign's photo as the first, double-width card of the row.
 * cutout: the tilted photo over very large words, then the row.
 */
export type ShowstopperLook = { kind: 'banner' } | { kind: 'lookbook' } | { kind: 'cutout' };

type Picture = NonNullable<ShowstopperTile['image']>;
type BannerProps = { tile: ShowstopperTile; look: ShowstopperLook; id: string | undefined; cta: string | null };

function LookbookPhoto({ tile, image, cta }: { tile: ShowstopperTile; image: Picture; cta: string | null }) {
  return (
    <div className={`bitten lookbook__photo${tile.lowLogo ? ' has-low-logo' : ''}`}>
      {/* biome-ignore lint/a11y/useAnchorContent: a repeat for the mouse; the BiteLink below leads to the same address by keyboard and screen reader. */}
      <a href={tile.href} tabIndex={-1} aria-hidden="true" className="banner__cover">
        <BannerPicture image={image} square />
      </a>
      <BiteLink href={tile.href} cta={cta} title={tile.title} left />
    </div>
  );
}

function Banner({ tile, look, id, cta }: BannerProps) {
  if (look.kind === 'cutout')
    return (
      <CutoutBanner
        id={id}
        href={tile.href}
        title={tile.title}
        subtitle={tile.subtitle}
        image={tile.image?.wide2x ?? tile.image?.wide ?? tile.video?.poster}
        alt={tile.image?.alt ?? tile.title}
        cta={cta}
      />
    );
  return (
    <BrandBanner
      focus={tile.focus}
      zoom={tile.zoom}
      phoneFocus={tile.phoneFocus}
      framed={tile.framed}
      lowLogo={tile.lowLogo}
      text={tile.text}
      words={tile.words}
      id={id}
      href={tile.href}
      title={tile.title}
      subtitle={tile.subtitle}
      description={tile.description}
      cta={cta}
      image={tile.image}
      video={tile.video}
    />
  );
}

/**
 * A brand or campaign "showstopper": its banner (title, link, picture or
 * video), a row of its products and a Follow button: beside the heading in a
 * lookbook (an edit of several brands is followed by its own name), otherwise,
 * for a brand, under the products with its name.
 */
export default function Showstopper({
  tile,
  look = { kind: 'banner' },
}: {
  tile: ShowstopperTile;
  look?: ShowstopperLook | undefined;
}) {
  const id = tile.kind === 'campaign' ? undefined : tile.entityId;
  const cta = /\bNO_CTA\b/.test(`${tile.hints ?? ''} ${tile.frame?.hints ?? ''}`) ? null : (tile.cta ?? 'Shop now');
  const products = tile.products.map((product, i) => ({
    key: `${product.sku}-${i}`,
    node: <ProductCard product={product} />,
    className: undefined as string | undefined,
  }));
  const lookbook = look.kind === 'lookbook' && products.length > 1 && tile.image;

  const items = lookbook
    ? [
        {
          key: 'campaign',
          className: 'lookbook__lead',
          node: <LookbookPhoto tile={tile} image={lookbook} cta={cta} />,
        },
        ...products,
      ]
    : products;

  return (
    <TileFrame frame={tile.frame}>
      <div id={lookbook ? id : undefined} className={`showstopper showstopper--${lookbook ? 'lookbook' : look.kind}`}>
        {lookbook ? (
          <CarouselHeading
            title={tile.title}
            subtitle={tile.description ?? tile.subtitle}
            action={<FollowPill name={tile.brand ?? tile.follow ?? tile.title} kind="brand" className="pill--small" />}
          />
        ) : (
          <Banner tile={tile} look={look} id={id} cta={cta} />
        )}
        {items.length > 0 && <ScrollCarousel label="a carousel of items" items={items} />}
        {tile.brand && !lookbook && (
          <div className="showstopper__follow">
            <FollowPill name={tile.brand} kind="brand" />
            <p>{tile.brand}</p>
          </div>
        )}
      </div>
    </TileFrame>
  );
}
