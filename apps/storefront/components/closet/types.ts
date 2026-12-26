import type { Product } from '@/components/home/types';

/** A closet product: a product card and when the creator added it (YYYY-MM-DD; seed data, Brand shows no dates). */
export type ClosetProduct = Product & { added?: string };

export type ClosetPageData = {
  cursor: string | null;
  label: string;
  products: ClosetProduct[];
  next: string | null;
  prev: string | null;
  filtered?: boolean;
};

export type Closet = {
  id: string;
  collection: string;
  title: string;
  heading: string;
  creator: { name: string; href: string; avatar: string | null; count: string };
  pages: ClosetPageData[];
  suggestedTitle: string;
  suggested: { id: string; name: string; href: string; avatar: string; width: string }[];
};
