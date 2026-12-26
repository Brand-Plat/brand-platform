import type { NextRequest } from 'next/server';
import { searchSuggestions } from '@/lib/data/listings';
import type { Shop } from '@/lib/utils/shop';

// biome-ignore lint/style/useNamingConvention: Next.js finds a route's handler by its HTTP method's name
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get('q') ?? '';
  const s = req.nextUrl.searchParams.get('shop');
  const shop: Shop = s === 'men' || s === 'kids' ? s : 'women';
  return Response.json(searchSuggestions(shop, q.slice(0, 60)));
}
