export type LookMedium =
  | { type: 'image'; image: string; thumb: string; alt: string }
  | { type: 'video'; stream: string | null; poster: string | null };

type LookPrice = {
  current?: string | undefined;
  sale?: boolean;
  original?: string;
  from?: boolean;
};

export type LookProduct = {
  href: string;
  image: string | null;
  alt: string;
  brand: string;
  name: string;
  price: LookPrice;
  flags: { tone: 'neutral' | 'deal' | 'dark'; text: string }[];
  benefit: string | null;
};

type LookCreatorRef = { id: string | null; name: string; href: string; avatar: string | null };

export type LookCard = {
  href: string;
  label: string;
  alt: string;
  items: number | null;
  image: string | null;
  creator: LookCreatorRef | null;
};

export type Look = {
  kind: 'outfit' | 'video';
  id: string;
  shop: 'women' | 'men';
  creator: LookCreatorRef;
  gallery: LookMedium[];
  products: LookProduct[];
  carousels: { title: string; outfits: LookCard[] }[];
};
