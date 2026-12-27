import { type Answer, api, type Request } from '@repo/api-client';
import { formatMoney } from '@repo/contracts/money';
import { LONGEST_WAIT_MS } from '@/lib/client/longest-wait';
import { signedInHere } from '@/lib/client/session';
import { showToast } from '@/lib/client/toast';

export type Cart = Answer<'getCart'>;
export type BagItem = {
  sku: string;
  href: string;
  brand: string;
  name: string;
  image: string;
  colour: string | null;
  size: string;
  price: string;
  original: string | null;
  discount: string | null;
  quantity: number;
  most: number;
  gift?: true;
};
/** Sums as they are shown; the empty ones are left out. */
export type Sums = {
  subtotal: string;
  discount: string | null;
  delivery: string | null;
  giftCard: string | null;
  total: string;
  vat?: string;
  freeFrom?: string | null | undefined;
};
type Listener = (items: BagItem[], opened: boolean) => void;

const GIFT_PICTURE = '/gift-card.svg';
const TOLD = 'bag-changed';
const TOO_SLOW = 'That took too long. Check your bag before you try again.';
const SAVED_UNSEEN = 'Your change is saved, but we can’t show your updated bag. Reload the page to see it.';

let cart: Cart | null = null;
let items: BagItem[] = [];
let failed = false;
let first: Promise<boolean> | null = null;
let queue: Promise<unknown> = Promise.resolve();
const listeners = new Set<Listener>();

const percentOff = (now: number, before: number) => `-${Math.round((1 - now / before) * 100)}%`;

function itemOf(line: Cart['lines'][number]): BagItem {
  const { unitPrice, compareAt } = line;
  return {
    sku: line.offerId,
    href: `/${line.slug}.html`,
    brand: line.brand,
    name: line.title,
    image: line.image ?? '',
    colour: line.colour || null,
    size: line.sizeLabel,
    price: formatMoney(unitPrice),
    original: compareAt ? formatMoney(compareAt) : null,
    discount: compareAt ? percentOff(unitPrice.amountMinor, compareAt.amountMinor) : null,
    quantity: line.quantity,
    most: line.maxQuantity,
  };
}

const giftOf = (line: Cart['giftCardLines'][number]): BagItem => ({
  sku: line.lineId,
  href: '/giftvouchers/',
  brand: 'Gift card',
  name: `For ${line.recipientPhoneMasked}`,
  image: GIFT_PICTURE,
  colour: null,
  size: 'Sent by SMS',
  price: formatMoney(line.amount),
  original: null,
  discount: null,
  quantity: 1,
  most: 1,
  gift: true,
});

const tell = (opened: boolean) => {
  for (const listener of listeners) listener(items, opened);
};

function take(next: Cart, opened = false) {
  cart = next;
  failed = false;
  items = [...next.lines.map(itemOf).reverse(), ...next.giftCardLines.map(giftOf)];
  tell(opened);
}

async function inTime<K extends 'getCart' | 'getVariantBySlug' | 'setCartLine'>(
  id: K,
  request?: Request<K>,
): Promise<Answer<K>> {
  const signal = AbortSignal.timeout(LONGEST_WAIT_MS);
  try {
    const answer = await api(id, request, { signal });
    if (!signal.aborted) return answer;
  } catch (error) {
    if (!signal.aborted) throw error;
  }
  throw new Error(TOO_SLOW);
}

/** Reads the bag again; answers whether it could. */
export async function readAgain(): Promise<boolean> {
  try {
    take(await inTime('getCart'));
    return true;
  } catch {
    failed = cart === null;
    tell(false);
    return false;
  }
}

async function showSaved() {
  if (!(await readAgain())) showToast(SAVED_UNSEEN);
}

const said = (error: unknown) =>
  error instanceof Error && error.message ? error.message : 'Something went wrong. Try again.';

function change(make: () => Promise<Cart | void>, opened = false): Promise<boolean> {
  const turn = queue.then(async () => {
    try {
      const next = await make();
      if (next) take(next, opened);
      else await showSaved();
      try {
        localStorage.setItem(TOLD, String(Date.now()));
      } catch {}
      return true;
    } catch (error) {
      showToast(said(error));
      await readAgain();
      return false;
    }
  });
  queue = turn;
  return turn;
}

const setLine = (offerId: string, quantity: number) =>
  inTime('setCartLine', { params: { offerId }, body: { quantity } });

const slugOf = (href: string) =>
  decodeURIComponent(new URL(href, window.location.href).pathname).replace(/^\/|\.html$/g, '');

/**
 * Adds one of a size (or one more), and asks the mini-cart to open, unless
 * openMiniCart is false. Answers false when it couldn't, having said why.
 */
export function addToBag(item: { href: string; size: string; lookId?: string }, openMiniCart = true): Promise<boolean> {
  return change(async () => {
    const { offers } = await inTime('getVariantBySlug', { params: { slug: slugOf(item.href) } });
    const offer = offers.find((o) => o.sizeLabel === item.size) ?? (offers.length === 1 ? offers[0] : undefined);
    if (!offer) throw new Error('This size isn’t sold any more.');
    const already = cart ?? (await inTime('getCart'));
    const quantity = (already.lines.find((l) => l.offerId === offer.offerId)?.quantity ?? 0) + 1;
    return inTime('setCartLine', {
      params: { offerId: offer.offerId },
      body: { quantity, ...(item.lookId && { lookId: item.lookId }) },
    });
  }, openMiniCart);
}

export const setQuantity = (sku: string, quantity: number) => change(() => setLine(sku, quantity));

/** Puts a removed item back ("Undo"). */
export const restoreToBag = (item: BagItem) => change(() => setLine(item.sku, item.quantity));

export const removeFromBag = (item: BagItem) =>
  change(() => (item.gift ? api('removeGiftCardLine', { params: { lineId: item.sku } }) : setLine(item.sku, 0)));

export const addGiftCard = (amountMinor: number, recipientPhone: string, message: string) =>
  change(async () => {
    await api('setGiftCardLine', {
      params: { lineId: crypto.randomUUID() },
      body: { amount: { amountMinor, currency: 'ETB' }, recipientPhone, ...(message && { message }) },
    });
    take(await api('getCart'), true);
  });

const payWith = (giftCardId: string, off = false) =>
  api('applyGiftCardPayment', {
    body: { giftCardId, ...(off && { amount: { amountMinor: 0, currency: 'ETB' as const } }) },
  });

const GIFT_CODE = /^[A-Z0-9]{12}$/;

/** Uses a promotion's code or a gift card's; answers what is wrong with it, or null. */
export async function applyCode(typed: string): Promise<string | null> {
  const code = typed.toUpperCase().replace(/[^A-Z0-9]/g, '');
  try {
    if (GIFT_CODE.test(code)) {
      if (!signedInHere()) return 'Sign in to use a gift card.';
      await payWith((await api('redeemGiftCard', { body: { code } })).giftCardId);
      await showSaved();
    } else take((await api('applyPromoCode', { body: { code: typed.trim() } })).cart);
    return null;
  } catch (error) {
    return said(error);
  }
}
export const dropCode = () => change(async () => (await api('removePromoCode')).cart);
export const payWithGiftCard = (giftCardId: string, on: boolean) =>
  change(async () => void (await payWith(giftCardId, !on)));

/** The bag as last read; null until then. */
export const cartNow = () => cart;
/** Whether the bag couldn't be read at all. */
export const bagFailed = () => failed;

/** Every item counted, and what they come to. */
export function bagTotals(): Sums & { count: number } {
  if (!cart)
    return {
      count: 0,
      subtotal: formatMoney(0),
      discount: null,
      delivery: null,
      giftCard: null,
      total: formatMoney(0),
    };
  const { itemsGross, discount, delivery, giftCard, total } = cart.totals;
  const unknown = delivery.amountMinor === 0 && freeDelivery().left > 0 && !cart.promo && cart.lines.length > 0;
  return {
    count: cart.itemCount,
    subtotal: formatMoney(itemsGross),
    discount: discount.amountMinor ? formatMoney(-discount.amountMinor) : null,
    delivery: unknown ? null : formatMoney(delivery),
    giftCard: giftCard.amountMinor ? formatMoney(-giftCard.amountMinor) : null,
    total: formatMoney(total),
    freeFrom: cart.freeDeliveryFrom && formatMoney(cart.freeDeliveryFrom),
  };
}

/** How far the bag is from free delivery: what is left to add (santim) and how much of the way is done (0 to 1). */
export function freeDelivery() {
  const from = cart?.freeDeliveryFrom?.amountMinor ?? 0;
  const items = cart ? cart.lines.reduce((sum, l) => sum + l.lineTotal.amountMinor, 0) : 0;
  return { left: Math.max(0, from - items), done: from ? Math.min(1, items / from) : 1 };
}

/** Calls back with the bag once it is known and whenever it changes, here or in another tab. */
export function watchBag(listener: Listener) {
  listeners.add(listener);
  if (cart || failed) listener(items, false);
  else first ??= readAgain();
  const other = (e: StorageEvent) => {
    if (e.key === TOLD) void readAgain();
  };
  window.addEventListener('storage', other);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', other);
  };
}
