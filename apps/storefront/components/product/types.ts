import type { Product as ProductCardData } from '@/components/home/types';
import type { IconName } from '@/components/icons/icon';
import type { LookCard } from '@/components/look/types';

export type ProductMedium =
  | { type: 'image'; image: string; thumb: string; alt: string }
  | { type: 'video'; stream: string; poster: string; thumb: string; alt: string };

export type ProductSize = {
  sku: string;
  label: string;
  available: boolean;
  note: string | null;
  brandLabel?: string;
};

type AttributeRow = { label: string; value: string } | { text: string } | { tag: string };

export type ProductAccordion = {
  id: string;
  title: string;
  groups: { label: string | null; rows: AttributeRow[] }[];
};

type ProductRow = {
  heading: string[];
  seeMore: string | null;
  products: ProductCardData[];
};

export type ProductPageData = {
  slug: string;
  sku: string;
  title: string;
  shop: 'women' | 'men';
  category: { name: string; href: string } | null;
  brand: { name: string; href: string | null };
  name: string;
  colour: string | null;
  flags: { kind: string; label: string }[];
  usp?: string;
  gallery: ProductMedium[];
  price: {
    discount: string | null;
    current: string;
    original: string | null;
    from: boolean | null;
    label: string | null;
  };
  sizes: ProductSize[];
  sizeGuide: { label: string; cta: string } | null;
  sizeAdvice?: { message: string; icon: boolean } | null;
  sizeRecommendation?: boolean;
  // biome-ignore lint/style/useNamingConvention: the name is a key of the saved product files (seed/content/products), read as they are.
  atAGlance?: GlanceAttribute[] | null;
  highlights: string[];
  distinction: { title: string; text: string; cta: string | null } | null;
  colours?: { name: string; image: string; href: string | null }[] | null;
  matching?: MatchingSet | null;
  accordions: ProductAccordion[];
  standard: {
    amount: string;
    explanation: string | null;
    verification: { label: string; value: string } | null;
  } | null;
  standardTitle: string | null;
  outfits: { heading: string[]; cards: LookCard[] } | null;
  carousels: ProductRow[];
  reviews: boolean;
  linkGroups: { brands: PlainLink[]; inspiration: PlainLink[] };
};

/** One "At a glance" row: its value, or a range with the applied step marked. */
export type GlanceAttribute =
  | { label: string; icon: IconName | null; value: string }
  | { label: string; icon: IconName | null; range: { label: string; applied: boolean }[] };

type PlainLink = { title: string; link: string; text: string };

/** A size guide's tables (content/size-guides/<kind>.json). */
export type SizeChart = {
  sections: {
    title: string;
    note: string | null;
    pictures: (string | null)[] | null;
    columns: string[];
    rows: string[][];
  }[];
};

/** Ratings and written reviews (content/reviews/<slug>.json). */
export type ProductReviews = {
  average: number;
  ratings: number;
  distribution: number[];
  total: number;
  reviews: { stars: number; title: string; text: string; locale: string | null; author: string; published: string }[];
};

/** One product in "Matching items". */
export type MatchingItem = {
  href: string;
  brand: string;
  name: string;
  image: { src: string; alt: string };
  price: ProductCardData['price'];
  flags: ProductCardData['flags'];
  note: string | null;
};

/** "Matching items": two heading lines, this product's own picture beside them on phones, and the products. */
export type MatchingSet = { title: string; subtitle: string; image: string | null; items: MatchingItem[] };
