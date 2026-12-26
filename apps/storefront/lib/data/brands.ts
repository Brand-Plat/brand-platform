import 'server-only';

import type { BrandLink } from '@/lib/data/info-types';
import { allProducts, type Summary } from '@/lib/data/listings';

export type Brand = BrandLink & { products: number };

const shopIs = (shop: Summary['shop']) => (p: Summary) => p.shop === shop && !forKids(p);
const says = (words: RegExp) => (p: Summary) => words.test(p.hay);
const forKids = says(/\b(kids?|child|children|junior|baby|boys?|girls?)\b/);
const footwear = says(/shoe|trainer|boot|sandal|loafer|slipper|sneaker|heel|wellies|ballet|mule/);
const accessory = says(
  /accessor|bag|wallet|purse|glasses|jewel|bracelet|earring|necklace|ring\b|scar(f|ves)|hats?\b|beanie|caps?\b|belt|watch|glove/,
);
const forHome = says(/home|cushion|kitchen|bath|bedding|candle|vase/);

const LISTS: { href: string; text: string; has: (p: Summary) => boolean }[] = [
  { href: '/brands/', text: 'All Brands', has: () => true },
  { href: '/brands/women/', text: 'Women', has: shopIs('women') },
  { href: '/brands/men/', text: 'Men', has: shopIs('men') },
  { href: '/brands/kids/', text: 'Kids', has: forKids },
  { href: '/brands/boys/', text: 'Boys', has: says(/\bboys?\b/) },
  { href: '/brands/girls/', text: 'Girls', has: says(/\bgirls?\b/) },
  { href: '/brands/shoes/', text: 'Shoes', has: footwear },
  { href: '/brands/clothing/', text: 'Clothing', has: (p) => !footwear(p) && !accessory(p) && !forHome(p) },
  { href: '/brands/sports/', text: 'Sports', has: says(/sport|running|training/) },
  { href: '/brands/accessories/', text: 'Accessories', has: accessory },
  { href: '/brands/premium/', text: 'Designer', has: says(/premium|designer/) },
  { href: '/brands/sale/', text: 'Sale', has: (p) => p.sale },
];

const slugOf = (name: string) =>
  name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

function brandsOf(products: Summary[]): Brand[] {
  const found = new Map<string, Brand>();
  for (const { brand, brandSlug } of products) {
    if (!brand) continue;
    const known = found.get(brand);
    if (known) known.products++;
    else found.set(brand, { name: brand, href: `/${brandSlug || slugOf(brand)}/`, products: 1 });
  }
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
}

const kept = new WeakMap<Summary[], Map<string, Brand[]>>();
function brandsIn(list: (typeof LISTS)[number]): Brand[] {
  const products = allProducts();
  let lists = kept.get(products);
  if (!lists) {
    lists = new Map();
    kept.set(products, lists);
  }
  let brands = lists.get(list.href);
  if (!brands) {
    brands = brandsOf(products.filter(list.has));
    lists.set(list.href, brands);
  }
  return brands;
}

/** Every brand's name, A to Z. */
export const brandNames = (): string[] => brandsIn(LISTS[0]!).map((b) => b.name);

const mostItems = (brands: Brand[], count: number) =>
  [...brands].sort((a, b) => b.products - a.products).slice(0, count);

/** The brands with the most to choose from, A to Z. */
export const popularBrandNames = (count = 24): string[] => {
  const popular = new Set(mostItems(brandsIn(LISTS[0]!), count).map((b) => b.name));
  return brandNames().filter((name) => popular.has(name));
};

const letterOf = (name: string) => {
  const first = slugOf(name).charAt(0).toUpperCase();
  return first >= 'A' && first <= 'Z' ? first : '#';
};
const POPULAR = 10;

export const BRAND_LISTS = LISTS.map((l) => l.href);

export type BrandList = {
  title: string;
  popular: Brand[];
  tabs: { text: string; href: string }[];
  sections: { letter: string; brands: BrandLink[] }[];
};

/** The list at one of Brands A–Z's addresses; null when it isn't one. */
export function brandList(path: string): BrandList | null {
  const list = LISTS.find((l) => l.href === path);
  if (!list) return null;
  const brands = brandsIn(list);
  const letters = new Map<string, BrandLink[]>();
  for (const { name, href } of brands) {
    const letter = letterOf(name);
    letters.set(letter, [...(letters.get(letter) ?? []), { name, href }]);
  }
  return {
    title: list.href === '/brands/' ? 'Brands A–Z' : `${list.text} brands A–Z`,
    popular: mostItems(brands, POPULAR),
    tabs: LISTS.filter((l) => l === list || brandsIn(l).length > 0).map(({ text, href }) => ({ text, href })),
    sections: [...letters]
      .sort(([a], [b]) => Number(a === '#') - Number(b === '#') || a.localeCompare(b))
      .map(([letter, brands]) => ({ letter, brands })),
  };
}
