import type { Frame } from './tile-frame';

type Image = { src: string; alt: string };

export type Product = {
  sku: string;
  href: string;
  brand: string;
  name: string;
  image: { alt: string; small: string; medium?: string; large?: string };
  flags: { kind: string; label: string }[];
  price: { text: string; sale: boolean; strike: boolean; accent?: boolean | undefined }[];
  benefit: string | null;
  sponsored?: boolean;
  titleId?: string;
  hover?: { picture: string | null; sizes: string[] };
};

export type ShowstopperTile = {
  type: 'showstopper';
  look?: 'lookbook';
  focus?: string;
  zoom?: number;
  phoneFocus?: string;
  text?: 'dark' | 'dark-on-phones' | 'dark-on-desktop';
  words?: 'side';
  framed?: boolean;
  lowLogo?: boolean | 'narrow';
  kind?: 'campaign';
  entityId: string;
  hints: string;
  title: string;
  subtitle: string;
  description: string | null;
  href: string;
  cta?: string;
  brand: string | null;
  follow?: string;
  image?: {
    alt: string;
    narrow: string;
    wide: string;
    wide2x?: string;
    priority?: boolean;
  };
  video?: { src: string; poster: string; mobileSrc?: string; mobilePoster?: string };
  products: Product[];
  frame?: Frame;
  wide?: boolean;
};

export type StatementEntryPointTile = {
  type: 'statement-entry-point';
  focus?: string;
  phoneFocus?: string;
  text?: 'dark' | 'dark-on-phones' | 'dark-on-desktop';
  words?: 'side';
  entityId: string;
  hints: string;
  shortId: string;
  title: string;
  subtitle: string;
  href: string;
  cta: string;
  landscape: Image;
  portrait: Image;
};

export type CommunicationTile = {
  type: 'communication';
  entityId: string;
  hints: string;
  title: string;
  subtitle: string | null;
  description: string | null;
  image: Image | null;
  href?: string;
  cta: { text: string; href: string } | null;
};

export type CollectionCard = { entityId: string; title: string; subtitle: string | null; href: string; image: Image };

export type CollectionCarouselTile = {
  type: 'collection-card-carousel' | 'popular-collection-carousel';
  entityId: string;
  hints: string;
  title: string;
  subtitle: string | null;
  cta: { text: string; href: string } | null;
  cards: CollectionCard[];
  folders?: boolean;
  frame?: Frame;
  wide?: boolean | undefined;
};

export type OutfitStyleCard = {
  entityId: string;
  kind: string;
  title: string;
  subtitle: string;
  href: string;
  images: string[];
};

export type OutfitInspirationTile = {
  type: 'outfit-inspiration';
  entityId: string;
  hints: string;
  title: string;
  subtitle: string;
  cards: OutfitStyleCard[];
};

type CommunicationSlotTile = {
  type: 'communication-slot';
  slot: string;
  tiles: CommunicationTile[];
};

/** A carousel of recommended products: "We think you'll like these", "Pick up where you left off". */
export type ProductCarouselTile = {
  type: 'product-carousel';
  entityId: string;
  hints: string;
  signedIn?: boolean;
  title: string;
  subtitle: string | null;
  cta: { text: string; href: string } | null;
  products: Product[];
  frame?: Frame;
};

/** "Steal the look": the shop's outfits from content/get-the-look/<shop>.json. */
export type GetTheLookTile = {
  type: 'get-the-look';
  entityId: string;
  hints: string;
  shop: 'women' | 'men';
  title: string;
  subtitle: string | null;
  cta: { text: string; href: string } | null;
  frame?: Frame;
};

/** A story shows a picture, or a video's poster (the video itself plays in the story viewer). */
export type Story = {
  entityId: string;
  title: string;
  subtitle: string;
  image?: Image;
  video?: { poster: string; width: number; height: number };
  sponsored?: boolean;
};

/** "Stories that inspire": tall picture cards with a title over them. */
export type StoryCarouselTile = {
  type: 'story-carousel';
  entityId: string;
  hints: string;
  title: string;
  subtitle: string | null;
  cta: { text: string; href: string } | null;
  stories: Story[];
  frame?: Frame;
};

type CategoryCard = {
  entityId: string;
  hints: string;
  title: string;
  href: string;
  image: Image & { width: number; height: number };
};

/** A row of category cards (the kids home's "Don't Miss Out"). */
export type CategoryCarouselTile = {
  type: 'category-carousel';
  entityId: string;
  hints: string;
  aboveFold?: boolean;
  title: string;
  subtitle: string | null;
  cards: CategoryCard[];
};

/** One of our creators (content/creators) and where their face is in their photo: x and y from 0 to 1, and how much closer to crop. */
export type CreatorFace = { id: string; x: number; y: number; zoom: number };

/** "Follow my style": a dark row of the shop's creators, their faces in circles. */
export type CreatorRowTile = {
  type: 'creator-row';
  entityId: string;
  hints: string;
  title: string;
  subtitle: string | null;
  creators: CreatorFace[];
};

/** "Shop with me": one creator in front of what is in their closet; another one each page load. */
export type CreatorSpotlightTile = {
  type: 'creator-spotlight';
  entityId: string;
  hints: string;
  title: string;
  subtitle: string;
  creators: CreatorFace[];
};

type KidsInterestsTile = { type: 'kids-interests' };

export type FeedTile =
  | ProductCarouselTile
  | GetTheLookTile
  | StoryCarouselTile
  | CategoryCarouselTile
  | KidsInterestsTile
  | ShowstopperTile
  | StatementEntryPointTile
  | CommunicationTile
  | CommunicationSlotTile
  | CollectionCarouselTile
  | OutfitInspirationTile
  | CreatorRowTile
  | CreatorSpotlightTile;
