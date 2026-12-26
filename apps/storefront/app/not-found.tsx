import type { Metadata } from 'next';
import ShopNotFound, { NOT_FOUND_TITLE } from '@/components/layout/shop-not-found';

export const metadata: Metadata = { title: NOT_FOUND_TITLE };

/** Any address the shop doesn't have, with a 404. */
export default ShopNotFound;
