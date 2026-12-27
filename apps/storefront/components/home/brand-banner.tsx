import type { CSSProperties } from 'react';
import InfoIcon from '@/components/icons/info-icon';
import BannerVideo from '@/components/ui/banner-video';
import BiteLink from './bite-link';
import type { ShowstopperTile } from './types';

type Props = {
  focus?: string | undefined;
  zoom?: number | undefined;
  phoneFocus?: string | undefined;
  framed?: boolean | undefined;
  lowLogo?: ShowstopperTile['lowLogo'];
  text?: ShowstopperTile['text'];
  words?: ShowstopperTile['words'];
  id?: string | undefined;
  href: string | null;
  title: string;
  level?: 'h1' | 'h2';
  subtitle?: string | null | undefined;
  description?: string | null;
  cta: string | null;
  image?: ShowstopperTile['image'] | null;
  video?:
    | { src: string; poster: string; mobileSrc?: string | undefined; mobilePoster?: string | undefined }
    | null
    | undefined;
  scrollId?: string;
  tall?: boolean;
  drifting?: boolean | undefined;
  info?: boolean;
};

/** A campaign picture: the wide file, or the near-square one, which keeps its logo in a narrower frame. */
export function BannerPicture({
  image,
  square = false,
}: {
  image: NonNullable<ShowstopperTile['image']>;
  square?: boolean;
}) {
  const load = image.priority ? { fetchPriority: 'high' as const } : { loading: 'lazy' as const };
  if (square) return <img src={image.narrow} alt={image.alt} {...load} />;
  return (
    <picture>
      <source srcSet={image.narrow} media="screen and (max-width: 767px)" />
      <img src={image.wide2x ?? image.wide} alt={image.alt} {...load} />
    </picture>
  );
}

const LONG = 20;
const VERY_LONG = 42;
const sizeOf = (title: string) => (title.length > VERY_LONG ? ' is-very-long' : title.length > LONG ? ' is-long' : '');

const mediaClass = ({ framed, zoom, drifting, lowLogo }: Pick<Props, 'framed' | 'zoom' | 'drifting' | 'lowLogo'>) =>
  [
    'banner__media',
    framed && 'is-framed',
    zoom && 'is-zoomed',
    drifting && 'drifting',
    lowLogo && (lowLogo === 'narrow' ? 'has-low-logo-on-phones' : 'has-low-logo'),
  ]
    .filter(Boolean)
    .join(' ');

export default function BrandBanner({
  focus,
  zoom,
  phoneFocus,
  framed = false,
  lowLogo = false,
  text,
  words,
  id,
  href,
  title,
  // biome-ignore lint/style/useNamingConvention: JSX takes a lowercase name for an HTML tag, so an element chosen at run time needs a capital.
  level: Title = 'h2',
  subtitle,
  description,
  cta,
  image,
  video,
  scrollId,
  tall = false,
  drifting = false,
  info = true,
}: Props) {
  const card = (kind: string) => `${kind}${video ? ` ${kind}--video` : ''}`;
  // biome-ignore lint/a11y/useAnchorContent: a repeat for the mouse; the BiteLink below leads to the same address by keyboard and screen reader.
  const cover = !video && href && <a href={href} tabIndex={-1} aria-hidden="true" className="banner__cover" />;
  return (
    <section
      id={id}
      className={`banner${tall ? ' banner--tall' : ''}${text ? ` banner--${text}` : ''}${words ? ` banner--words-${words}` : ''}`}
      aria-label={subtitle ? `${title}, ${subtitle}` : title}
    >
      <div
        className={mediaClass({ framed, zoom, drifting, lowLogo })}
        style={{ '--focus': focus, '--phone-focus': phoneFocus, '--zoom': zoom } as CSSProperties}
      >
        {video ? (
          <BannerVideo
            src={video.src}
            poster={video.poster}
            mobileSrc={video.mobileSrc}
            mobilePoster={video.mobilePoster}
          />
        ) : (
          image && <BannerPicture image={image} />
        )}
      </div>
      <div className={card('banner__side')}>{cover}</div>
      <div className={card('banner__photo')}>
        {cover}
        <div className="banner__words">
          <Title className={`banner__title${sizeOf(title)}`}>{title}</Title>
          {subtitle && <p className="banner__line">{subtitle}</p>}
          {description && <p className="banner__more">{description}</p>}
        </div>
        {href && <BiteLink href={href} cta={cta} title={title} scrollId={scrollId} />}
      </div>
      <div className={card('banner__side')}>{cover}</div>
      {info && (
        <button
          type="button"
          className="banner__info"
          aria-label="How recommendations work"
          aria-haspopup="dialog"
          aria-expanded="false"
        >
          <InfoIcon />
        </button>
      )}
    </section>
  );
}
