import type { ReactNode, RefObject } from 'react';
import ArrowRightIcon from '@/components/icons/arrow-right-icon';
import { Icon } from '@/components/icons/icon';
import CardHeart from '@/components/ui/card-heart';
import Flags from '@/components/ui/flags';
import PillText from '@/components/ui/pill-text';
import Price from '@/components/ui/price';
import ScrollCarousel from '@/components/ui/scroll-carousel';
import type { StoryProduct, StorySlide } from '@/lib/data/types';
import { keyed } from '@/lib/utils/keyed';

function Heading({
  slide,
  // biome-ignore lint/style/useNamingConvention: JSX takes a lowercase name for an HTML tag, so an element chosen at run time needs a capital.
  level: Level,
}: {
  slide: { title?: string; subtitle?: string };
  level: 'h2' | 'h3';
}) {
  if (!slide.title && !slide.subtitle) return null;
  return (
    <Level className="story-slide__title">
      {slide.title}
      {slide.subtitle && <span>{slide.subtitle}</span>}
    </Level>
  );
}

function StoryLink({ link, title }: { link: { label: string; href: string }; title: string | undefined }) {
  return (
    <a
      className="pill"
      href={link.href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={title ? `${link.label} — ${title}` : undefined}
    >
      <PillText>{link.label}</PillText>
      <span className="pill__arrow">
        <ArrowRightIcon className="" />
      </span>
    </a>
  );
}

function Product({ product, kind }: { product: StoryProduct; kind: 'strip' | 'card' }) {
  const { href, brand, name, image, price, soldOut } = product;
  return (
    <article className={`story-product story-product--${kind}`}>
      <a href={href}>
        <div className="story-product__picture">
          <img src={image.src} alt="" data-sold-out={soldOut} />
          {soldOut && <Flags flags={[{ kind: 'SOLD_OUT', label: 'Sold out' }]} />}
        </div>
        <div className="story-product__words">
          <strong>{brand}</strong>
          <span className="story-product__name">{name}</span>
          <Price parts={price} />
        </div>
      </a>
      <CardHeart />
    </article>
  );
}

function Products({ products }: { products: StoryProduct[] }) {
  if (products.length === 1) return <Product product={products[0]!} kind="strip" />;
  return (
    <ScrollCarousel
      label="a carousel of items"
      className="story-products"
      items={products.map((product, i) => ({
        key: `${i}-${product.href}`,
        node: <Product product={product} kind="strip" />,
      }))}
    />
  );
}

type OnSponsor = (button: HTMLButtonElement) => void;

function SponsoredButton({ onSponsor }: { onSponsor: OnSponsor }) {
  return (
    <button
      type="button"
      className="story-slide__sponsored"
      aria-haspopup="dialog"
      onClick={(e) => onSponsor(e.currentTarget)}
    >
      Sponsored
      <Icon name="info" />
    </button>
  );
}

function mediaOf(slide: StorySlide, film: RefObject<HTMLVideoElement | null> | undefined): ReactNode {
  return 'picture' in slide && slide.picture ? (
    <img className="story-slide__media" src={slide.picture.src} alt={slide.picture.alt} draggable={false} />
  ) : 'video' in slide && slide.video ? (
    // biome-ignore lint/a11y/useMediaCaption: the story data has no caption file yet, so there is no track to give
    <video
      ref={film}
      className="story-slide__media"
      width={slide.video.width}
      height={slide.video.height}
      preload="auto"
      playsInline
      controlsList="nodownload"
      tabIndex={-1}
    />
  ) : null;
}

function wordsOf(slide: StorySlide, onSponsor: OnSponsor): ReactNode {
  switch (slide.layout) {
    case 'cover':
      return (
        <>
          {slide.sponsored && <SponsoredButton onSponsor={onSponsor} />}
          <Heading slide={slide} level="h2" />
          <StoryLink link={slide.link} title={slide.title} />
        </>
      );
    case 'card':
      return (
        <>
          <Heading slide={slide} level="h3" />
          {slide.text && <p>{slide.text}</p>}
          {slide.link && <StoryLink link={slide.link} title={slide.title} />}
        </>
      );
    case 'caption':
      return (
        <>
          <Heading slide={slide} level="h3" />
          {slide.text && <p>{slide.text}</p>}
        </>
      );
    case 'products':
      return (
        <>
          <p className="story-slide__lead">{slide.title}</p>
          <Products products={slide.products} />
        </>
      );
    case 'shelf':
      return keyed(slide.products, (product) => product.href).map(({ key, item }) => (
        <Product key={key} product={item} kind="card" />
      ));
    default:
      return null;
  }
}

/** One slide of a story, as its layout says (lib/data/stories.ts). `film` is its video, for the player to play. */
export default function StorySlideView({
  slide,
  cover,
  film,
  hidden = false,
  onSponsor,
}: {
  slide: StorySlide;
  cover: string;
  film?: RefObject<HTMLVideoElement | null>;
  hidden?: boolean;
  onSponsor: OnSponsor;
}) {
  const media = mediaOf(slide, film);
  const waits = slide.layout === 'cover' || ('video' in slide && !!slide.video);
  const words = wordsOf(slide, onSponsor);
  return (
    <div className={`story-slide story-slide--${slide.layout}`} hidden={hidden}>
      {media && (
        <div className="story-slide__picture" {...(waits && { style: { backgroundImage: `url("${cover}")` } })}>
          {media}
        </div>
      )}
      {words && <div className="story-slide__words">{words}</div>}
    </div>
  );
}
