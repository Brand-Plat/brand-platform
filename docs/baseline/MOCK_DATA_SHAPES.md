# Mock data shapes

> Snapshot of `apps/storefront` at commit `2339906` (27 December 2026), taken for T0-001. It is not updated when the shop changes. It records what the imported shop does, not what we agreed to build: a screen listed here is not a requirement. Requirements win where they differ. Problems are in [GAP_REGISTER.md](GAP_REGISTER.md).

## How to read it

- The demo content itself is private and is not in this repository. This document gives its fields only, never its values.
- The shop reads it from `SEED_DIR` (by default `seed/` beside `apps/`), in `content/`. A file that isn't there is replaced by the empty stand-in of the same name in `apps/storefront/content/empty/`, or the page is "not found".
- The types are copied from the code with the comments taken out, so the names match what the screens use. Some files have no type in the code: those shapes were read from the files, and say so. A `?` marks a field some files lack.
- "Screens" are the ids in [UI_INVENTORY.md](UI_INVENTORY.md).

## Where every shape differs from the API

| In the demo content | In the API |
|---|---|
| A price is text, ready to show ("Br 1,000"), sometimes in styled parts | `Money`: `amountMinor` and `currency` |
| A product is known by its address (`slug`) and a code (`sku`) | `productId`, `variantId` (a colour) and `offerId` (a size), all UUIDs |
| A size is a code, a label, a yes or no and a note | An offer with `availability` |
| A "deal" flag is text and a colour name | `compareAt` and promotions |
| A date is text, in several forms | ISO 8601 in UTC |
| A link is a finished address | The shop builds it from an id or a slug |
| A picture is an address, sometimes in two or three widths | `image`: one address |
| Text is fixed in English | The same: the interface is English only |

## Home feeds

**Files:** `home/women`, `home/men`, `home/kids`. **Screens:** SF-02, SF-03; the carousels are used again in SF-05, SF-16 and SF-19.

`Frame` is made by the shop from a tile's ids. A file is `{ heading, tiles, moreLinks: { brands, inspiration } }`; `moreLinks` holds lists of `{ title, link, text }`. `hints` and `entityId` are ids kept from the source; nothing reads their meaning.

```ts
type Image = {
  src: string;
  alt: string;
}

type Product = {
  sku: string;
  href: string;
  brand: string;
  name: string;
  image: {
    alt: string;
    small: string;
    medium?: string;
    large?: string;
  };
  flags: {
    kind: string;
    label: string;
  }[];
  price: {
    text: string;
    sale: boolean;
    strike: boolean;
    accent?: boolean | undefined;
  }[];
  benefit: string | null;
  sponsored?: boolean;
  titleId?: string;
  hover?: {
    picture: string | null;
    sizes: string[];
  };
}

type ShowstopperTile = {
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
  video?: {
    src: string;
    poster: string;
    mobileSrc?: string;
    mobilePoster?: string;
  };
  products: Product[];
  frame?: Frame;
  wide?: boolean;
}

type StatementEntryPointTile = {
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
}

type CommunicationTile = {
  type: 'communication';
  entityId: string;
  hints: string;
  title: string;
  subtitle: string | null;
  description: string | null;
  image: Image | null;
  href?: string;
  cta: {
    text: string;
    href: string;
  } | null;
}

type CommunicationSlotTile = {
  type: 'communication-slot';
  slot: string;
  tiles: CommunicationTile[];
}

type CollectionCard = {
  entityId: string;
  title: string;
  subtitle: string | null;
  href: string;
  image: Image;
}

type CollectionCarouselTile = {
  type: 'collection-card-carousel' | 'popular-collection-carousel';
  entityId: string;
  hints: string;
  title: string;
  subtitle: string | null;
  cta: {
    text: string;
    href: string;
  } | null;
  cards: CollectionCard[];
  folders?: boolean;
  frame?: Frame;
  wide?: boolean | undefined;
}

type OutfitStyleCard = {
  entityId: string;
  kind: string;
  title: string;
  subtitle: string;
  href: string;
  images: string[];
}

type OutfitInspirationTile = {
  type: 'outfit-inspiration';
  entityId: string;
  hints: string;
  title: string;
  subtitle: string;
  cards: OutfitStyleCard[];
}

type ProductCarouselTile = {
  type: 'product-carousel';
  entityId: string;
  hints: string;
  signedIn?: boolean;
  title: string;
  subtitle: string | null;
  cta: {
    text: string;
    href: string;
  } | null;
  products: Product[];
  frame?: Frame;
}

type GetTheLookTile = {
  type: 'get-the-look';
  entityId: string;
  hints: string;
  shop: 'women' | 'men';
  title: string;
  subtitle: string | null;
  cta: {
    text: string;
    href: string;
  } | null;
  frame?: Frame;
}

type Story = {
  entityId: string;
  title: string;
  subtitle: string;
  image?: Image;
  video?: {
    poster: string;
    width: number;
    height: number;
  };
  sponsored?: boolean;
}

type StoryCarouselTile = {
  type: 'story-carousel';
  entityId: string;
  hints: string;
  title: string;
  subtitle: string | null;
  cta: {
    text: string;
    href: string;
  } | null;
  stories: Story[];
  frame?: Frame;
}

type CategoryCard = {
  entityId: string;
  hints: string;
  title: string;
  href: string;
  image: Image & {
    width: number;
    height: number;
  };
}

type CategoryCarouselTile = {
  type: 'category-carousel';
  entityId: string;
  hints: string;
  aboveFold?: boolean;
  title: string;
  subtitle: string | null;
  cards: CategoryCard[];
}

type CreatorFace = {
  id: string;
  x: number;
  y: number;
  zoom: number;
}

type CreatorRowTile = {
  type: 'creator-row';
  entityId: string;
  hints: string;
  title: string;
  subtitle: string | null;
  creators: CreatorFace[];
}

type CreatorSpotlightTile = {
  type: 'creator-spotlight';
  entityId: string;
  hints: string;
  title: string;
  subtitle: string;
  creators: CreatorFace[];
}

type KidsInterestsTile = {
  type: 'kids-interests';
}

type FeedTile = ProductCarouselTile | GetTheLookTile | StoryCarouselTile | CategoryCarouselTile | KidsInterestsTile | ShowstopperTile | StatementEntryPointTile | CommunicationTile | CommunicationSlotTile | CollectionCarouselTile | OutfitInspirationTile | CreatorRowTile | CreatorSpotlightTile

type Frame = {
  id: string | null;
  entityId: string;
  hints: string;
  className?: string;
}
```

## Welcome page

**Files:** `home/welcome`. **Screens:** SF-01.

Read from the files.

```ts
type Welcome = {
  title: string;
  description: string;
  start: string;
  shops: { label: string; href: string; target: string }[];
  slides: { alt: string; src: string; wide: string; title: string; subtitle: string; info?: string }[];
  moreLinks: { brands: MoreLink[]; inspiration: MoreLink[] };
}

type MoreLink = { title: string; link: string; text: string }
```

## Kids interests

**Files:** `home/kids-interests`. **Screens:** SF-03.

Read from the files.

```ts
type KidsInterests = {
  entityId: string;
  hints: string;
  anchor: string;
  title: string;
  subtitle: string;
  description: string;
  save: string;
  options: { key: string; label: string; subtitle: string; image: string; background: string; color: string; hover: string }[];
}
```

## Products

**Files:** `products/<slug>`. **Screens:** SF-05; the summaries (`Summary`, under Listings) feed SF-04, SF-09, SF-16, SF-17 and the search box.

`ProductCardData` is `Product` under Home feeds. `IconName` is the name of one of the shop's icons.

```ts
type ProductPageData = {
  slug: string;
  sku: string;
  title: string;
  shop: 'women' | 'men';
  category: {
    name: string;
    href: string;
  } | null;
  brand: {
    name: string;
    href: string | null;
  };
  name: string;
  colour: string | null;
  flags: {
    kind: string;
    label: string;
  }[];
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
  sizeGuide: {
    label: string;
    cta: string;
  } | null;
  sizeAdvice?: {
    message: string;
    icon: boolean;
  } | null;
  sizeRecommendation?: boolean;
  atAGlance?: GlanceAttribute[] | null;
  highlights: string[];
  distinction: {
    title: string;
    text: string;
    cta: string | null;
  } | null;
  colours?: {
    name: string;
    image: string;
    href: string | null;
  }[] | null;
  matching?: MatchingSet | null;
  accordions: ProductAccordion[];
  standard: {
    amount: string;
    explanation: string | null;
    verification: {
      label: string;
      value: string;
    } | null;
  } | null;
  standardTitle: string | null;
  outfits: {
    heading: string[];
    cards: LookCard[];
  } | null;
  carousels: ProductRow[];
  reviews: boolean;
  linkGroups: {
    brands: PlainLink[];
    inspiration: PlainLink[];
  };
}

type ProductMedium = {
  type: 'image';
  image: string;
  thumb: string;
  alt: string;
} | {
  type: 'video';
  stream: string;
  poster: string;
  thumb: string;
  alt: string;
}

type ProductSize = {
  sku: string;
  label: string;
  available: boolean;
  note: string | null;
  brandLabel?: string;
}

type AttributeRow = {
  label: string;
  value: string;
} | {
  text: string;
} | {
  tag: string;
}

type ProductAccordion = {
  id: string;
  title: string;
  groups: {
    label: string | null;
    rows: AttributeRow[];
  }[];
}

type ProductRow = {
  heading: string[];
  seeMore: string | null;
  products: ProductCardData[];
}

type GlanceAttribute = {
  label: string;
  icon: IconName | null;
  value: string;
} | {
  label: string;
  icon: IconName | null;
  range: {
    label: string;
    applied: boolean;
  }[];
}

type PlainLink = {
  title: string;
  link: string;
  text: string;
}

type MatchingItem = {
  href: string;
  brand: string;
  name: string;
  image: {
    src: string;
    alt: string;
  };
  price: ProductCardData['price'];
  flags: ProductCardData['flags'];
  note: string | null;
}

type MatchingSet = {
  title: string;
  subtitle: string;
  image: string | null;
  items: MatchingItem[];
}
```

## Reviews

**Files:** `reviews/<slug>`. **Screens:** SF-05.

Stage C. `author` is a person's display name and `text` is what they wrote, so real reviews must never be used as demo content.

```ts
type ProductReviews = {
  average: number;
  ratings: number;
  distribution: number[];
  total: number;
  reviews: {
    stars: number;
    title: string;
    text: string;
    locale: string | null;
    author: string;
    published: string;
  }[];
}
```

## Size guides

**Files:** own text: `size-guides/clothing`, `size-guides/shoes`. **Screens:** SF-05.

```ts
type SizeChart = {
  sections: {
    title: string;
    note: string | null;
    pictures: (string | null)[] | null;
    columns: string[];
    rows: string[][];
  }[];
}
```

## Listings

**Files:** `listings/<name>`. **Screens:** SF-04.

A file describes a listing, not its products: the shop picks those from the product files. `Tile` is what it makes of one.

```ts
type ListingInfo = {
  path: string;
  search: string;
  shop: Shop;
  metaTitle: string;
  title: string;
  heading: string;
  breadcrumbs: Crumb[];
  back: {
    name: string;
    href: string;
  } | null;
  chips: Crumb[];
  tree: TreeNode[] | null;
  categoriesToggle?: boolean;
  quickFilters: QuickFilter[];
  sideFilters: SideFilter[];
  seo: SeoBlock[] | null;
  linkGroups: LinkGroup[];
  facets?: Facet[];
  query?: string;
  titleBrand?: {
    name: string;
    href: string;
  };
  brandPage?: string;
}

type Crumb = {
  name: string;
  href: string;
}

type TreeNode = {
  name: string;
  href?: string;
  current?: boolean;
  disabled?: boolean;
  children?: TreeNode[];
}

type Filter = {
  label: string;
  selected?: number | undefined;
}

type QuickFilter = Filter & {
  kind: string;
}

type SideFilter = Filter & {
  id: string;
  more?: boolean;
}

type SeoBlock = {
  tag: 'h2' | 'h3' | 'p';
  parts: Part[];
} | {
  tag: 'ul';
  items: Part[][];
}

type Part = string | {
  text: string;
  href: string;
}

type LinkGroup = {
  title: string;
  more: {
    text: string;
    href: string;
  } | null;
  links: {
    title: string;
    link: string;
    text: string;
  }[];
}

type Tile = {
  slug: string;
  href: string;
  brand: string;
  name: string;
  image: {
    src: string;
    alt: string;
  } | null;
  pictures: {
    src: string;
    alt: string;
  }[];
  inStock: string[];
  flags: {
    kind: string;
    label: string;
  }[];
  price: PricePart[];
}

type PricePart = {
  text: string;
  sale?: boolean;
  strike?: boolean;
  from?: boolean;
}

type Summary = Tile & Matchable & {
  shop: 'women' | 'men';
  hay: string;
  category: string;
  brandSlug: string;
  sale: boolean;
  video: boolean;
  colour: string;
  sizes: string[];
  amount: number;
}

type Matchable = {
  brand: string;
  colour: string;
  sizes: string[];
  amount: number;
  sale: boolean;
  marks: {
    kind: string;
    label: string;
  }[];
  details: Record<string, string>;
}

type Shop = 'women' | 'men' | 'kids'

type FilterButton = {
  id: string;
  label: string;
  facets: Facet[];
}

type Selection = {
  values: Record<string, string[]>;
  range: Record<string, [
    number,
    number
  ]>;
  toggles: string[];
  sort: SortKey;
}

type Facet = DiscreteFacet | RangeFacet | ToggleFacet

type DiscreteFacet = {
  type: 'discrete';
  key: string;
  label: string;
  group: string | null;
  description: string | null;
  uriKey: string;
  options: FacetOption[];
}

type FacetOption = {
  key: string;
  label: string;
  uriKey: string;
  swatch?: {
    hexCode?: string;
  };
  children?: string[];
}

type RangeFacet = {
  type: 'range';
  key: string;
  label: string;
  group: string | null;
  description: string | null;
  min: number;
  max: number;
  fromKey: string;
  toKey: string;
  unit: string;
}

type ToggleFacet = {
  type: 'toggle';
  key: string;
  label: string;
  group: string | null;
  description: string | null;
  uriKey: string;
}

type SortKey = 'POPULARITY' | 'NEW_IN' | 'PRICE_ASC' | 'PRICE_DESC' | 'SALE'
```

## Menus

**Files:** `navigation/categories`, `navigation/mobile-menu`, `navigation/phone-categories`, `navigation/listing-pages`. **Screens:** SF-50, SF-04.

`phone-categories` is `{ women, men, kids }`, each a list of `{ label, href }`. `listing-pages` maps an address to a `MenuPage`, or to another address.

```ts
type Categories = Record<`${Shop}-home` | 'general', Category[]>

type Category = {
  name: string;
  href: string;
  columns: {
    title: string;
    links: MenuLink[];
  }[];
  promos: {
    name: string;
    href: string;
    src: string;
  }[];
}

type MenuLink = {
  name: string;
  href: string;
  icon?: IconName | '' | null;
}

type MobileMenu = {
  title: string;
  close: string;
  groups: Record<Group, PhoneCategory[]>;
  links: {
    name: string;
    href: string;
    id: string;
  }[];
}

type Group = 'Women' | 'Men' | 'Kids'

type PhoneCategory = {
  name: string;
  image: string;
  sale?: boolean;
  sections: {
    title: string;
    items: (MenuLink & {
      isNew?: boolean;
    })[];
  }[];
}

type MenuPage = {
  shop: Shop;
  metaTitle: string;
  title: string;
  heading: string;
  breadcrumbs: [
    string,
    string
  ][];
}
```

## Landing pages

**Files:** `landing/<name>`, and `<name>.phone` where a phone gets another. **Screens:** SF-07, SF-11.

`Frame` is under Home feeds; here the files hold it.

```ts
type LandingContent = {
  path: string;
  title: string;
  heading: {
    text: string;
    subtitle?: string;
  } | null;
  blocks: LandingBlock[];
  phoneAreas: string | null;
  linkGroups: {
    title: string;
    more: Link | null;
    links: {
      title: string;
      link: string;
      text: string;
    }[];
  }[];
}

type Block<T extends string, D> = {
  type: T;
  frame: Frame;
} & D

type LandingBlock = Block<'story-mosaic', {
  title: string | null;
  stories: Story[];
}> | Block<'story-grid', {
  stories: Story[];
}> | Block<'subscribe', {
  title: string;
  text: string;
}> | Block<'brand-links', {
  title: string | null;
  links: Link[];
}> | Block<'product-grid', {
  title: string | null;
  subtitle: string | null;
  hearts: boolean;
  products: (Product & {
    label?: string;
  })[];
}> | Block<'hero-slider', {
  single: boolean;
  slides: HeroSlide[];
}> | Block<'immersive-story', {
  heading: {
    label: string;
    title: string;
    subtitle: string | null;
  } | null;
  mobile: Video | null;
  desktop: Video | null;
  link?: Link;
  image?: {
    alt: string;
    src: string;
    wide: string | null;
  };
  href?: string;
  text?: NonNullable<ShowstopperTile['text']>;
  words?: NonNullable<ShowstopperTile['words']>;
}> | Block<'link-chips', {
  links: Link[];
}> | Block<'text', {
  title: string;
  subtitle: string | null;
  description: string | null;
  link: Link | null;
}> | Block<'collection-card-carousel', {
  title: string;
  subtitle: string | null;
  cta: Link | null;
  cards: CollectionCard[];
  wide?: boolean;
  look?: 'panels';
  logos?: boolean;
}> | Block<'season-carousel', {
  title: string;
  subtitle: string | null;
  cta: Link | null;
  cards: (CollectionCard & {
    image: Picture;
  })[];
}> | Block<'collection-gallery', {
  title: string;
  subtitle: string | null;
  cards: CollectionCard[];
  logos?: boolean;
}> | Block<'highlight', {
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
}> | Block<'outfit-carousel', {
  title: string;
  subtitle: string | null;
  cta: Link | null;
}> | Block<'story-carousel', {
  title: string;
  subtitle: string | null;
  cta: Link | null;
  stories: Story[];
}> | Block<'showstopper', {
  kind: 'campaign';
  designer?: boolean;
  title: string;
  subtitle: string | null;
  description: string | null;
  href: string;
  cta: string;
  brand: null;
  image?: {
    alt: string;
    wide: string;
    narrow: string;
  };
  video?: Video & {
    mobileSrc?: string;
    mobilePoster?: string;
  };
  products: Product[];
  text?: NonNullable<ShowstopperTile['text']>;
  words?: NonNullable<ShowstopperTile['words']>;
}> | Block<'product-carousel', {
  title: string;
  subtitle: string | null;
  cta: Link | null;
  products: Product[];
}> | Block<'style-quiz', {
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
}> | Block<'fact-cards', {
  title: string;
  subtitle: string | null;
  cards: {
    title: string;
    text: string;
    image: {
      src: string;
      alt: string;
    } | null;
  }[];
}> | Block<'empty', Record<never, never>>

type HeroSlide = {
  href: string;
  title: string;
  subtitle: string | null;
  cta: string | null;
  image: Picture | null;
  parallax?: boolean;
  text?: NonNullable<ShowstopperTile['text']>;
  focus?: string;
  words?: NonNullable<ShowstopperTile['words']>;
}

type Picture = {
  src: string;
  alt: string;
  width?: number;
  height?: number;
  sources?: {
    media: string;
    srcSet: string;
  }[];
}

type Link = {
  text: string;
  href: string;
}

type Video = {
  src: string;
  poster: string;
}
```

## Brand pages

**Files:** `explore/<brand>` and `<brand>.phone`, `explore/title-pictures`, `designer-pages`. **Screens:** SF-08.

`title-pictures` maps a page to its pictures. `designer-pages` is `{ paths: string[] }`: the pages drawn in the designer colours.

```ts
type Explore = {
  path: string;
  name: string;
  title: string;
  hero: Banner | null;
  designer?: boolean;
  chips: {
    label: string;
    links: {
      text: string;
      href: string;
    }[];
  } | null;
  rows: ExploreRow[];
}

type ExploreRow = {
  kind: 'products';
  banner: Banner & {
    id: string | null;
  };
  products: Product[];
} | {
  kind: 'story';
  href: string;
  title: string;
  subtitle: string | null;
  text: string | null;
  cta: string | null;
  image: {
    alt: string;
    src: string;
  };
  stream: string | null;
}

type Banner = {
  title: string;
  subtitle: string | null;
  description?: string | null;
  image: {
    alt: string;
    wide: string;
    narrow: string;
  } | null;
  cta?: {
    text: string;
    label: string | null;
    href: string;
  } | null;
  href?: string;
  heading?: string;
  lowLogo?: boolean;
} & Pick<ShowstopperTile, 'look' | 'focus' | 'zoom' | 'phoneFocus' | 'text' | 'words'>
```

## Collections

**Files:** `collections/<id>`. **Screens:** SF-09, and links from SF-02 and SF-07.

Either the file lists its `products`, or `picks` or `theme` says how to choose them.

```ts
type Collection = {
  id: string;
  path: string;
  header: CollectionHeader | null;
  filters: string[];
  facets?: Facet[];
  linkGroups: LinkGroup[];
  products: Product[];
  selection: Selection;
  title?: string;
  allFilters?: boolean;
}

type CollectionHeader = {
  title: string;
  subtitle: string | null;
  description: string | null;
  image: {
    alt: string;
    wide: string;
    narrow: string;
  } | null;
  lowLogo?: boolean;
  designer?: boolean;
  follow?: string | undefined;
}

type Saved = Omit<Collection, 'products' | 'selection' | 'linkGroups'> & {
  products?: Product[];
  linkGroups?: LinkGroup[];
  shop?: 'women' | 'men';
  theme?: Theme;
  picks?: string[];
}

type Theme = {
  words?: string[];
  cats?: string[];
  minPrice?: number;
}
```

## Story articles

**Files:** `releases/<id>`, `releases/index` (an id to a title). **Screens:** SF-10.

A `text` block holds HTML, which the shop puts on the page as it is. The real content module must not accept that.

```ts
type ReleasePage = {
  path: string;
  title: string;
  blocks: ReleaseBlock[];
  linkGroups: {
    title: string;
    more: {
      text: string;
      href: string;
    } | null;
    links: {
      title: string;
      link: string;
      text: string;
    }[];
  }[];
}

type ReleaseBlock = {
  type: 'ribbon';
  brand: string;
  href: string;
} | {
  type: 'header';
  title: string;
  subtitle: string | null;
  intro: string | null;
  by: string | null;
  date: string | null;
  length: string | null;
  sponsored: boolean;
  image?: {
    alt: string;
    wide: string;
    narrow: string;
  };
  video?: {
    wide: {
      src: string;
      poster: string;
    } | null;
    narrow: {
      src: string;
      poster: string;
    } | null;
  };
} | {
  type: 'text';
  html: string;
} | {
  type: 'gallery';
  items: ReleaseMedium[];
} | {
  type: 'media';
  wide: boolean;
  item: ReleaseMedium;
} | {
  type: 'products';
  title: string;
  cta?: {
    text: string;
    href: string;
  } | undefined;
  products: Product[];
} | {
  type: 'pick';
  title: string;
  text: string;
  product: Product | null;
} | {
  type: 'highlight';
  title: string;
  text: string;
  item: ReleaseMedium | null;
  products: Product[];
} | {
  type: 'quote';
  text: string;
  by: string | null;
} | {
  type: 'brand';
  title: string;
  text: string;
  href: string;
  image: {
    src: string;
    alt: string;
  } | null;
} | {
  type: 'more';
  stories: {
    href: string;
    title: string;
    subtitle: string | null;
    image: {
      src: string;
      alt: string;
    };
  }[];
} | {
  type: 'subscribe';
}

type ReleaseMedium = {
  src: string;
  alt: string;
} | {
  video: string;
  poster: string;
}
```

## Stories

**Files:** `stories/<id>`, `stories/index`, `stories/sponsors`. **Screens:** SF-11.

`index` maps an id to `{ title, slides, carousel }`. `sponsors` maps an id to a sponsor's name.

```ts
type StoryData = {
  id: string;
  title: string;
  slides: StorySlide[];
}

type StorySlide = {
  id?: string;
} & (({
  layout: 'cover';
  link: StoryLink;
  sponsored?: true;
} & Media & Words) | ({
  layout: 'card';
  text?: string;
  link?: StoryLink;
} & Media & Words) | ({
  layout: 'caption';
  text?: string;
} & Media & Words) | ({
  layout: 'products';
  title: string;
  products: StoryProduct[];
} & Media) | {
  layout: 'shelf';
  products: StoryProduct[];
} | ({
  layout: 'plain';
} & Media) | {
  layout: 'empty';
})

type StoryProduct = Pick<Product, 'href' | 'brand' | 'name' | 'price'> & {
  image: StoryPicture;
  soldOut?: true;
}

type StoryPicture = {
  src: string;
  alt: string;
}

type Media = {
  picture?: StoryPicture;
  video?: {
    width: number;
    height: number;
    stream?: string;
  };
}

type Words = {
  title?: string;
  subtitle?: string;
}

type StoryLink = {
  label: string;
  href: string;
}

type StoryCover = {
  id: string;
  title: string;
  carousel: string;
  image: {
    src: string;
    alt: string;
  };
}
```

## "Steal the look"

**Files:** `get-the-look/women`, `get-the-look/men`; `looks/more-links` for the links below. **Screens:** SF-12, and a carousel in SF-02.

```ts
type GetTheLookData = {
  styles: {
    value: string;
    label: string;
  }[];
  byStyle: Record<string, StyleFeed>;
  outfits: Record<string, Outfit>;
  creators: Record<string, Creator>;
}

type StyleFeed = {
  grid: string[];
  spotlight: {
    creator: string;
    outfits: string[];
  } | null;
  more: string[];
}

type Outfit = {
  href: string;
  alt: string;
  label?: string;
  image: string;
  creator: string;
  items: number;
}

type Creator = {
  name: string;
  href: string;
  avatar?: string | undefined;
}
```

## Outfits and videos

**Files:** `looks/outfits/<id>`, `looks/videos/<id>`. **Screens:** SF-13.

```ts
type Look = {
  kind: 'outfit' | 'video';
  id: string;
  shop: 'women' | 'men';
  creator: LookCreatorRef;
  gallery: LookMedium[];
  products: LookProduct[];
  carousels: {
    title: string;
    outfits: LookCard[];
  }[];
}

type LookMedium = {
  type: 'image';
  image: string;
  thumb: string;
  alt: string;
} | {
  type: 'video';
  stream: string | null;
  poster: string | null;
}

type LookProduct = {
  href: string;
  image: string | null;
  alt: string;
  brand: string;
  name: string;
  price: LookPrice;
  flags: {
    tone: 'neutral' | 'deal' | 'dark';
    text: string;
  }[];
  benefit: string | null;
}

type LookPrice = {
  current?: string | undefined;
  sale?: boolean;
  original?: string;
  from?: boolean;
}

type LookCard = {
  href: string;
  label: string;
  alt: string;
  items: number | null;
  image: string | null;
  creator: LookCreatorRef | null;
}

type LookCreatorRef = {
  id: string | null;
  name: string;
  href: string;
  avatar: string | null;
}
```

## Creators

**Files:** `creators/<id>`. **Screens:** SF-14.

`name`, `bio` and the pictures describe a person: the demo files must stay private.

```ts
type CreatorProfile = {
  id: string;
  name: string;
  shop: 'women' | 'men';
  meta: {
    title: string;
    description: string;
  };
  postsLabel: string | null;
  counts?: {
    followers: number;
    favourites: number;
  } | null | undefined;
  bio: string | null;
  colors: {
    background: string;
    follow: string;
    text: string;
  };
  avatar: string;
  hero: {
    image: string;
    alt: string;
    phone: {
      image: string;
      alt: string;
    } | null;
  } | null;
  posts: CreatorPost[];
  feed: FeedPart[];
  closet: Closet | null;
  suggested: SuggestedCreator[];
  divider: {
    text: string;
    value: string;
    transform: string;
  } | null;
  getTheLookHref: string;
}

type CreatorPost = {
  type: 'outfit';
  id: string;
  href: string;
  alt: string;
  label?: string;
  image: string;
  items: number;
} | {
  type: 'video';
  id: string;
  href: string;
  label: string;
  stream: string;
  shop?: boolean;
}

type Closet = {
  title: string;
  fullHref: string | null;
  initial: Product[];
  all: Product[];
  filters?: FilterButton[];
  pool?: ClosetItem[];
}

type ClosetItem = ClosetMatchable & {
  product: Product;
}

type FeedPart = {
  kind: 'posts';
  from: number;
  to: number;
} | {
  kind: 'closet';
} | {
  kind: 'suggested';
} | {
  kind: 'divider';
}

type SuggestedCreator = {
  id: string;
  name: string;
  href: string;
  avatar: string;
  width: number;
}

type ClosetMatchable = {
  values: Record<string, string[]>;
  price: number;
  toggles: string[];
  added: string;
}
```

## Closets

**Files:** `closets/<id>`. **Screens:** SF-15.

`closets/<id>` is a creator's whole closet. The `Closet` under Creators is the part their page shows.

```ts
type Closet = {
  id: string;
  collection: string;
  title: string;
  heading: string;
  creator: {
    name: string;
    href: string;
    avatar: string | null;
    count: string;
  };
  pages: ClosetPageData[];
  suggestedTitle: string;
  suggested: {
    id: string;
    name: string;
    href: string;
    avatar: string;
    width: string;
  }[];
}

type ClosetPageData = {
  cursor: string | null;
  label: string;
  products: ClosetProduct[];
  next: string | null;
  prev: string | null;
  filtered?: boolean;
}

type ClosetProduct = Product & {
  added?: string;
}
```

## Boards

**Files:** `boards/<id>`, `account/boards`, `account/radar-boards`. **Screens:** SF-17, SF-18, SF-41.

A file has no `items`: the shop picks them by the board's filters. `account/boards` is `{ owned: string[], saved: string[] }`.

The last type was read from the file; the code has none.

```ts
type Board = {
  id: string;
  path: string;
  title: string;
  description: string | null;
  owner: {
    name: string;
    avatar: string | null;
    href: string | null;
  };
  updated: string | null;
  filters: string[];
  items: BoardItem[];
}

type BoardItem = Summary & {
  sku: string;
  key: string;
  category: BoardCategory;
}

type BoardCategory = 'SHOES' | 'CLOTHING' | 'SPORTS' | 'ACCESSORIES'

type LinkedBoard = {
  title: string | null;
  shop: 'women' | 'men';
}

type RadarBoard = { title: string; href: string; by: string; avatar: string; cover: string; pictures: string[] }
```

## Account lists

**Files:** `account/closet`, `account/follows`. **Screens:** SF-38, SF-39.

Read from the files.

```ts
type AccountCloset = {
  kinds: Record<'women' | 'men', { tops: string[]; bottoms: string[]; shoes: string[] }>;
  sizes: { clothing: { title: string; sizes: string[] }[]; shoes: { title: string; sizes: string[] }[] };
}

type Follows = {
  brands: { name: string; href: string; image: string }[];
  creators: { name: string; href: string; image: string }[];
}
```

## Bag

**Files:** `bag-wall`. **Screens:** SF-19 when the bag is empty.

The two rows of products under the bag come from the home feeds.

Read from the files.

```ts
type BagWall = Record<'women' | 'men', { slug: string; image: string; ratio: number }[]>
```

## Gift cards

**Files:** `gift-cards`. **Screens:** SF-43.

Read from the files.

```ts
type GiftCards = { designs: { image: string; alt: string; name: string | null }[] }
```

## Saved pages

**Files:** `pages/*`, and own text: `pages/*`. **Screens:** SF-27 to SF-47, one file each.

A file with `signedIn` is an account page: it only names the address and title. The rest carry a `view`.

```ts
type SavedPage = {
  path: string;
  title: string;
  view?: InfoView;
  linkGroups: LinkGroup[];
  appBanner?: boolean;
  usp?: boolean;
  signedIn?: boolean;
  header?: boolean;
  footer?: boolean;
}

type InfoView = {
  kind: 'newsletter';
} | {
  kind: 'gift-card';
  design: string;
} | {
  kind: 'brands';
  popular: (BrandLink & {
    products: number;
  })[];
  tabs: InfoLink[];
  sections: {
    letter: string;
    brands: BrandLink[];
  }[];
}

type BrandLink = {
  name: string;
  href: string;
}

type InfoLink = {
  text: string;
  href: string;
}
```

## Addresses that changed

**Files:** `gone`. **Screens:** SF-48.

Read from the files.

```ts
type Gone = { removed: string[]; moved: Record<string, string> }
```

## Own text

**Files:** own text: `site`, `company`, `footer`, `help`, `account/notes`, `account/pages`. **Screens:** SF-27 to SF-30, SF-40, SF-44, SF-50 to SF-52.

In the repository. The company details are placeholders ([PLACEHOLDERS.md](../PLACEHOLDERS.md)). `site` holds page titles and the words of the header menus, the dialogs and the cookie notice, one object for each.

Read from the files.

```ts
type Company = { name: string; legalName: string; address: string; phone: string; email: string; support: string; app: string }

type Footer = {
  columns: { title: string; links?: { name: string; href: string }[]; marks?: object[]; href?: string }[][];
  legal: { name: string; href: string }[];
}

type HelpTopic = { key: string; href: string; name: string }

type AccountNotes = { mobileNumberInfo: string; returnsNone: string; recommendationsSaved: string }

type AccountPages = { nav: { title: string; links: object[] }[] }
```

## Kept in the browser

**Files:** none: `localStorage`, `sessionStorage` for the order just placed and the last link pressed, and cookies. **Screens:** the hearts, Follow buttons and boards on most screens.

No operation holds these yet. Sign-out clears none of them except the signed-in mark (GAP-008).

| What | Written by | Would belong to |
|---|---|---|
| Favourites, and the board each is on | the heart on a card | saved-items (C) |
| Boards made | "Create board" | saved-items (C) |
| Brands and creators followed | Follow buttons | social (C) |
| Items owned, for size advice | "From your closet" | fit (C) |
| Kids interests | the kids home | none |
| Recommendations switch | the account page | recommendations (C) |
| Reminders for sold-out sizes | the product page, and the bag button on cards and boards | none |
| Cookie answer (`analytics`, `maps`) | the cookie notice | identity consents |
| Address, delivery time and wallet last chosen | checkout | none |
| Tips already seen, and which message was shown | tips and message slots | stays in the browser |
| The order just placed | checkout | stays in the browser |
| When the bag last changed | the bag | stays in the browser |
| When a link inside the shop was last pressed (`intro-inside`), to skip the opening animation | the script in `app/layout.tsx` | stays in the browser |
| Cookies the shop sets: the shop last opened (`home_shop`), this visit and whether it is the first (`home_visit`, `home_visitor`), the app banner closed (`app-banner-closed`), and the mark that somebody is signed in (`signed-in`, the only one sign-out clears). The API sets its own: the session (`customer_session`) and the id of an anonymous bag | `proxy.ts`, the app banner, sign-in | stays in the browser |
