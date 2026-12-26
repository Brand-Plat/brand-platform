import type { Frame } from '@/components/home/tile-frame';
import type { CollectionCard, Product, ShowstopperTile, Story } from '@/components/home/types';

type Picture = {
  src: string;
  alt: string;
  width?: number;
  height?: number;
  sources?: { media: string; srcSet: string }[];
};

type Link = { text: string; href: string };
type Video = { src: string; poster: string };

type Block<T extends string, D> = { type: T; frame: Frame } & D;

export type HeroSlide = {
  href: string;
  title: string;
  subtitle: string | null;
  cta: string | null;
  image: Picture | null;
  parallax?: boolean;
  text?: NonNullable<ShowstopperTile['text']>;
  focus?: string;
  words?: NonNullable<ShowstopperTile['words']>;
};

export type LandingBlock =
  | Block<'story-mosaic', { title: string | null; stories: Story[] }>
  | Block<'story-grid', { stories: Story[] }>
  | Block<'subscribe', { title: string; text: string }>
  | Block<'brand-links', { title: string | null; links: Link[] }>
  | Block<
      'product-grid',
      {
        title: string | null;
        subtitle: string | null;
        hearts: boolean;
        products: (Product & { label?: string })[];
      }
    >
  | Block<'hero-slider', { single: boolean; slides: HeroSlide[] }>
  | Block<
      'immersive-story',
      {
        heading: { label: string; title: string; subtitle: string | null } | null;
        mobile: Video | null;
        desktop: Video | null;
        link?: Link;
        image?: { alt: string; src: string; wide: string | null };
        href?: string;
        text?: NonNullable<ShowstopperTile['text']>;
        words?: NonNullable<ShowstopperTile['words']>;
      }
    >
  | Block<'link-chips', { links: Link[] }>
  | Block<'text', { title: string; subtitle: string | null; description: string | null; link: Link | null }>
  | Block<
      'collection-card-carousel',
      {
        title: string;
        subtitle: string | null;
        cta: Link | null;
        cards: CollectionCard[];
        wide?: boolean;
        look?: 'panels';
        logos?: boolean;
      }
    >
  | Block<
      'season-carousel',
      { title: string; subtitle: string | null; cta: Link | null; cards: (CollectionCard & { image: Picture })[] }
    >
  | Block<
      'collection-gallery',
      {
        title: string;
        subtitle: string | null;
        cards: CollectionCard[];
        logos?: boolean;
      }
    >
  | Block<
      'highlight',
      {
        href: string | null;
        image: Picture | null;
        video: Video | null;
        title: string;
        subtitle: string | null;
        description: string | null;
        cta: Link | null;
        products: Product[];
        logos?: boolean;
        follow?: string;
        opens?: boolean;
        designer?: boolean;
        parallax?: boolean;
      }
    >
  | Block<'outfit-carousel', { title: string; subtitle: string | null; cta: Link | null }>
  | Block<'story-carousel', { title: string; subtitle: string | null; cta: Link | null; stories: Story[] }>
  | Block<
      'showstopper',
      {
        kind: 'campaign';
        designer?: boolean;
        title: string;
        subtitle: string | null;
        description: string | null;
        href: string;
        cta: string;
        brand: null;
        image?: { alt: string; wide: string; narrow: string };
        video?: Video & { mobileSrc?: string; mobilePoster?: string };
        products: Product[];
        text?: NonNullable<ShowstopperTile['text']>;
        words?: NonNullable<ShowstopperTile['words']>;
      }
    >
  | Block<'product-carousel', { title: string; subtitle: string | null; cta: Link | null; products: Product[] }>
  | Block<
      'style-quiz',
      {
        anchor: string;
        title: string;
        subtitle: string;
        description: string;
        save: string;
        options: {
          key: string;
          label: string;
          subtitle: string;
          image: string;
          background: string;
          color: string;
          hover: string;
        }[];
      }
    >
  | Block<
      'fact-cards',
      {
        title: string;
        subtitle: string | null;
        cards: { title: string; text: string; image: { src: string; alt: string } | null }[];
      }
    >
  | Block<'empty', Record<never, never>>;

export type LandingContent = {
  path: string;
  title: string;
  heading: { text: string; subtitle?: string } | null;
  blocks: LandingBlock[];
  phoneAreas: string | null;
  linkGroups: { title: string; more: Link | null; links: { title: string; link: string; text: string }[] }[];
};
