import { vi } from 'vitest';
import type { CardSizes } from '@/app/api/card-sizes/route';
import { markSignedIn } from '@/lib/client/session';

const EMPTY_CART = {
  lines: [],
  giftCardLines: [],
  itemCount: 0,
  totals: {},
  freeDeliveryFrom: null,
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

export function stubShop(card: CardSizes | null) {
  const bagged: string[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (url.startsWith('/api/card-sizes')) return card ? json(card) : json(null, 404);
    if (url.includes('/by-slug/')) {
      return json({ offers: (card?.sizes ?? []).map((s) => ({ offerId: s.sku, sizeLabel: s.label })) });
    }
    if (init?.method === 'PUT') bagged.push(decodeURIComponent(url.slice(url.lastIndexOf('/') + 1)));
    return json(EMPTY_CART);
  });
  return bagged;
}

export const size = (label: string, available = true) => ({ sku: `sku-${label}`, label, available, note: null });

export const card = (...sizes: CardSizes['sizes']): CardSizes => ({
  path: '/plain-tee.html',
  colour: 'Blue',
  sizes,
  picture: null,
});

export function stubLocation(pathname: string) {
  const place = {
    protocol: 'http:',
    origin: 'http://shop.test',
    pathname,
    search: '',
    href: `http://shop.test${pathname}`,
  };
  vi.spyOn(window, 'location', 'get').mockReturnValue(place as unknown as Location);
  return place;
}

export const noticesShown = () => [...document.querySelectorAll('.toast__text')].map((el) => el.textContent);

export function clearShop() {
  markSignedIn(false);
  localStorage.clear();
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
}
