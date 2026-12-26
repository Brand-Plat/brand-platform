import type { NextRequest } from 'next/server';
import type { ProductSize } from '@/components/product/types';
import { standInProduct } from '@/lib/data/links';
import { getProduct } from '@/lib/data/products';

export type CardSizes = {
  path: string;
  colour: string | null;
  sizes: ProductSize[];
  picture: { src: string; alt: string } | null;
};

const SLUG = /^\/([a-z0-9_-]+)\.html$/;

// biome-ignore lint/style/useNamingConvention: Next.js finds a route's handler by its HTTP method's name
export async function GET(req: NextRequest) {
  const asked = req.nextUrl.searchParams.get('p') ?? '';
  if (!SLUG.test(asked)) return Response.json(null, { status: 400 });
  let path = asked;
  let product = await getProduct(asked.match(SLUG)![1]!);
  if (!product) {
    const stand = standInProduct(asked);
    const slug = stand?.match(SLUG)?.[1];
    product = slug ? await getProduct(slug) : null;
    if (product) path = stand!;
  }
  if (!product) return Response.json(null, { status: 404 });
  const images = product.gallery.filter((m) => m.type === 'image');
  const shown = images[1] ?? images[0];
  const body: CardSizes = {
    path,
    colour: product.colour,
    sizes: product.sizes,
    picture: shown ? { src: shown.image, alt: shown.alt } : null,
  };
  return Response.json(body);
}
