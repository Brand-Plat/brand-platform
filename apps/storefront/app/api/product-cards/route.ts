import type { NextRequest } from 'next/server';
import { getProduct } from '@/lib/data/products';

export type ProductCard = {
  path: string;
  sku: string;
  brand: string;
  name: string;
  price: string;
  image: string;
  alt: string;
  flag: string | null;
};

// biome-ignore lint/style/useNamingConvention: Next.js finds a route's handler by its HTTP method's name
export async function GET(req: NextRequest) {
  const paths = req.nextUrl.searchParams.getAll('p').slice(0, 100);
  const cards = await Promise.all(
    paths.map(async (p): Promise<ProductCard | null> => {
      const slug = p.match(/^\/([a-z0-9_-]+)\.html$/)?.[1];
      const product = slug ? await getProduct(slug) : null;
      if (!product) return null;
      const picture = product.gallery.find((g) => g.type === 'image');
      return {
        path: p,
        sku: product.sku,
        brand: product.brand.name,
        name: product.name,
        price: product.price.current ?? '',
        image: picture && 'image' in picture ? picture.image : '',
        alt: picture && 'alt' in picture ? (picture.alt ?? '') : '',
        flag: product.flags[0]?.label ?? null,
      };
    }),
  );
  return Response.json(cards.filter(Boolean));
}
