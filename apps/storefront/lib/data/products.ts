import 'server-only';

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Answer } from '@repo/api-client';
import { formatMoney } from '@repo/contracts/money';
import { cache } from 'react';
import type { ProductPageData, ProductReviews, SizeChart } from '@/components/product/types';
import { apiForAll } from '@/lib/auth/api';
import {
  addedProduct,
  categoryName,
  discountOf,
  isOffSale,
  liveFlags,
  liveItem,
  type NewProduct,
  withLive,
} from '@/lib/data/live';
import { seedPath } from '@/lib/data/seed';

const SLUG = /^[a-z0-9_-]{1,200}$/;

async function readSaved(slug: string): Promise<ProductPageData | null> {
  try {
    return JSON.parse(await readFile(seedPath('products', `${slug}.json`), 'utf8')) as ProductPageData;
  } catch {
    return null;
  }
}

type Variant = Answer<'getVariantBySlug'>;
const LOW_STOCK = (left: number) => `Only ${left} left`;
const priceOf = (v: Pick<Variant, 'price' | 'compareAt'>, from: boolean | null): ProductPageData['price'] => ({
  current: formatMoney(v.price),
  original: v.compareAt && formatMoney(v.compareAt),
  discount: discountOf(v)?.replace(/^-(.+)$/, '$1 off') ?? null,
  from: from && !v.compareAt,
  label: null,
});

function withStock(page: ProductPageData, variant: Variant): ProductPageData {
  const bySize = new Map(variant.offers.map((o) => [o.sizeLabel, o]));
  const price = priceOf(variant, page.price.from);
  const live = { ...variant, status: 'ACTIVE', available: variant.offers.some((o) => o.available) };
  return {
    ...page,
    price,
    flags: liveFlags(page.flags, live, price.current !== page.price.current),
    sizes: page.sizes.map((size) => {
      const offer = bySize.get(size.label) ?? (variant.offers.length === 1 ? variant.offers[0] : undefined);
      return {
        ...size,
        available: offer?.available ?? false,
        note: offer?.available && offer.lowStock ? LOW_STOCK(offer.lowStock) : null,
      };
    }),
  };
}

function newPage({ variant, product }: NewProduct): ProductPageData {
  const own = product.variants.find((v) => v.variantId === variant.variantId);
  const category = categoryName(product.categoryId);
  const picture = `${variant.brand} ${variant.title}`;
  return {
    slug: variant.slug,
    sku: variant.slug,
    title: `${picture} - ${variant.colour} | Brand`,
    shop: product.audience === 'MEN' ? 'men' : 'women',
    category: category
      ? { name: category, href: product.audience === 'MEN' ? '/mens-clothing/' : '/womens-clothing/' }
      : null,
    brand: { name: variant.brand, href: null },
    name: `${variant.title} - ${variant.colour}`,
    colour: variant.colour,
    flags: [{ kind: 'OTHER', label: 'New' }],
    gallery: (own?.images ?? []).map(({ url }) => ({ type: 'image', image: url, thumb: url, alt: picture })),
    price: priceOf(variant, false),
    sizes: variant.offers.map((o) => ({
      sku: o.offerId,
      label: o.sizeLabel,
      available: o.available,
      note: o.available && o.lowStock ? LOW_STOCK(o.lowStock) : null,
    })),
    sizeGuide:
      variant.offers.length > 1 ? { label: 'Find the size that fits your measurements', cta: 'Open size guide' } : null,
    highlights: [],
    distinction: null,
    colours: variant.siblings.length
      ? [
          { name: variant.colour, image: own?.images[0]?.url ?? '', href: null },
          ...variant.siblings.map((s) => ({ name: s.colour, image: s.thumbnail ?? '', href: `/${s.slug}.html` })),
        ]
      : null,
    accordions: product.description
      ? [{ id: 'details', title: 'Details', groups: [{ label: null, rows: [{ text: product.description }] }] }]
      : [],
    standard: null,
    standardTitle: null,
    outfits: null,
    carousels: [],
    reviews: false,
    linkGroups: { brands: [], inspiration: [] },
  };
}

/** A product's page as it stands now; null when there is none, or it is off sale. */
export const getProduct = cache(async (slug: string): Promise<ProductPageData | null> => {
  if (!SLUG.test(slug) || isOffSale(slug)) return null;
  const saved = await readSaved(slug);
  if (!saved) {
    const added = addedProduct(slug);
    return added && newPage(added);
  }
  const page = withLive(saved);
  if (!liveItem(slug)) return page;
  try {
    return withStock(page, await apiForAll('getVariantBySlug', { params: { slug } }));
  } catch {
    return page;
  }
});

const read = async <T>(...parts: string[]): Promise<T | null> => {
  try {
    return JSON.parse(
      await readFile(
        parts[0] === 'size-guides' ? path.join(process.cwd(), 'content', ...parts) : seedPath(...parts),
        'utf8',
      ),
    ) as T;
  } catch {
    return null;
  }
};

/** A product's ratings and reviews, when there are any on file. */
export const getReviews = cache((slug: string) =>
  SLUG.test(slug) ? read<ProductReviews>('reviews', `${slug}.json`) : Promise.resolve(null),
);

async function readSizeChart(product: ProductPageData): Promise<SizeChart | null> {
  if (!product.sizeGuide) return null;
  const shoes =
    product.sizes.length > 0 &&
    product.sizes.every((s) => /^\d{1,2}(\.5)?$/.test(s.label) && parseFloat(s.label) <= 15);
  return read<SizeChart>('size-guides', shoes ? 'shoes.json' : 'clothing.json');
}

/** readSizeChart, read once per request (React cache). */
export const getSizeChart = cache(readSizeChart);
