import 'server-only';
import type { Shop } from '@/lib/utils/shop';
import kids from '@/seed/home/kids.json';
import men from '@/seed/home/men.json';
import women from '@/seed/home/women.json';
import { allProducts, type PricePart, type Tile } from './listings';

/** What a card on the page shows. */
export type RecoCard = Pick<Tile, 'slug' | 'href' | 'brand' | 'name' | 'image' | 'flags' | 'price'>;
export type RecoSection = { title: string; subtitle: string; products: RecoCard[] };

const SIZE = 48;
type Kind = 'plain' | 'recently-viewed' | 'sale';
const HOMES = { women, men, kids };

type CarouselProduct = {
  href: string;
  brand: string;
  name: string;
  image: { alt: string; small: string };
  flags: { kind: string; label: string }[];
  price: PricePart[];
};
type CarouselTile = {
  type: string;
  title?: string;
  subtitle?: string;
  cta?: { href: string } | null;
  products?: CarouselProduct[];
};

function kindOf(token: string): Kind | null {
  let text: string;
  try {
    text = Buffer.from(decodeURIComponent(token), 'base64').toString('utf8');
  } catch {
    return null;
  }
  const kind = text.match(/^reco-catalog=res-reco-personalized-products-(plain|recently-viewed|sale)-more$/)?.[1];
  return (kind as Kind | undefined) ?? null;
}

const slugOf = (href: string) => href.replace(/^.*\//, '').replace(/\.html.*$/, '');

export function getRecoSection(token: string, shop: Shop): RecoSection | null {
  const kind = kindOf(token);
  if (!kind) return null;
  const tiles = (HOMES[shop].tiles as CarouselTile[]).concat(
    shop === 'women' ? [] : (HOMES.women.tiles as CarouselTile[]),
  );
  const tile = tiles.find(
    (t) => t.type === 'product-carousel' && kindOf(t.cta?.href.split('/self/')[1]?.replace(/\/$/, '') ?? '') === kind,
  );
  if (!tile) return null;
  const own: RecoCard[] = (tile.products ?? []).map((p) => ({
    slug: slugOf(p.href),
    href: p.href,
    brand: p.brand,
    name: p.name,
    image: { src: p.image.small, alt: p.image.alt },
    flags: p.flags.map((f) => ({ kind: f.kind, label: f.label.trim() })).filter((f) => f.label),
    price: p.price.map((part) => ({ ...part, text: part.text.trim() })),
  }));
  const seen = new Set(own.map((c) => c.slug));
  const more =
    shop === 'kids'
      ? []
      : allProducts().filter((p) => p.shop === shop && !seen.has(p.slug) && (kind !== 'sale' || p.sale));
  const fill: RecoCard[] = more
    .slice(0, Math.max(0, SIZE - own.length))
    .map(({ slug, href, brand, name, image, flags, price }) => ({ slug, href, brand, name, image, flags, price }));
  return { title: tile.title ?? '', subtitle: tile.subtitle ?? '', products: [...own, ...fill] };
}
