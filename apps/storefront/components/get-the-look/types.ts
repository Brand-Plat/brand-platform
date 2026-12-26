export type Creator = { name: string; href: string; avatar?: string | undefined };
export type Outfit = {
  href: string;
  alt: string;
  label?: string;
  image: string;
  creator: string;
  items: number;
};
type StyleFeed = {
  grid: string[];
  spotlight: { creator: string; outfits: string[] } | null;
  more: string[];
};
export type GetTheLookData = {
  styles: { value: string; label: string }[];
  byStyle: Record<string, StyleFeed>;
  outfits: Record<string, Outfit>;
  creators: Record<string, Creator>;
};
