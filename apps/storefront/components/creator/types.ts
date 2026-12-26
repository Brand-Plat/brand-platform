import type { Product } from '@/components/home/types';
import type { ClosetMatchable } from '@/lib/utils/closet-filters';
import type { FilterButton } from '@/lib/utils/filter-query';

export type CreatorPost =
  | { type: 'outfit'; id: string; href: string; alt: string; label?: string; image: string; items: number }
  | {
      type: 'video';
      id: string;
      href: string;
      label: string;
      stream: string;
      shop?: boolean;
    };

export type Closet = {
  title: string;
  fullHref: string | null;
  initial: Product[];
  all: Product[];
  filters?: FilterButton[];
  pool?: ClosetItem[];
};

/** A closet product and the values its filters match: discrete facet key → option keys, the price, the toggles it has. */
export type ClosetItem = ClosetMatchable & { product: Product };

type SuggestedCreator = { id: string; name: string; href: string; avatar: string; width: number };

type FeedPart =
  | { kind: 'posts'; from: number; to: number }
  | { kind: 'closet' }
  | { kind: 'suggested' }
  | { kind: 'divider' };

export type CreatorProfile = {
  id: string;
  name: string;
  shop: 'women' | 'men';
  meta: { title: string; description: string };
  postsLabel: string | null;
  counts?: { followers: number; favourites: number } | null | undefined;
  bio: string | null;
  colors: { background: string; follow: string; text: string };
  avatar: string;
  hero: { image: string; alt: string; phone: { image: string; alt: string } | null } | null;
  posts: CreatorPost[];
  feed: FeedPart[];
  closet: Closet | null;
  suggested: SuggestedCreator[];
  divider: { text: string; value: string; transform: string } | null;
  getTheLookHref: string;
};
