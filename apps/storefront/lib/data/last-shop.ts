import 'server-only';
import { cookies } from 'next/headers';
import type { Shop } from '@/lib/utils/shop';
import { SHOP_COOKIE } from '@/lib/utils/visit';

/**
 * The shop home the visitor last opened (proxy.ts's home_shop cookie), Women
 * when there's none. Pages that belong to no shop (a story, a collection)
 * keep that shop's header.
 */
export async function lastShop(): Promise<Shop> {
  const last = (await cookies()).get(SHOP_COOKIE)?.value;
  return last === 'men' || last === 'kids' ? last : 'women';
}
