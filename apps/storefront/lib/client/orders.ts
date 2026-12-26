import type { Answer } from '@repo/api-client';
import { formatMoney } from '@repo/contracts/money';
import type { BagItem, Sums } from '@/lib/client/bag';
import { dayOf, windowOf } from '@/lib/utils/dates';

export type Order = Answer<'getMyOrder'>;
export type Line = Order['lines'][number];

const itemOf = (line: Line): BagItem => ({
  sku: line.orderLineId,
  href: line.slug ? `/${line.slug}.html` : '/giftvouchers/',
  brand: line.brand,
  name: line.title,
  image: line.image ?? '/gift-card.svg',
  colour: line.colour || null,
  size: line.sizeLabel,
  price: formatMoney(line.unitPrice),
  original: null,
  discount: null,
  quantity: line.quantity,
  most: line.quantity,
});

const giftOf = (g: Order['giftCards'][number]): BagItem => ({
  sku: g.lineId,
  href: '/giftvouchers/',
  brand: 'Gift card',
  name: `For ${g.recipientPhoneMasked}`,
  image: '/gift-card.svg',
  colour: null,
  size: 'Sent by SMS',
  price: formatMoney(g.amount),
  original: null,
  discount: null,
  quantity: 1,
  most: 1,
  gift: true,
});
export const itemsOf = (order: Pick<Order, 'lines' | 'giftCards'>) => [
  ...order.lines.map(itemOf),
  ...order.giftCards.map(giftOf),
];

export const sumsOf = ({ totals: t }: Pick<Order, 'totals'>): Sums => ({
  subtotal: formatMoney(t.itemsGross),
  discount: t.discount.amountMinor ? formatMoney(-t.discount.amountMinor) : null,
  delivery: formatMoney(t.delivery),
  giftCard: t.giftCard.amountMinor ? formatMoney(-t.giftCard.amountMinor) : null,
  total: formatMoney(t.total),
  vat: formatMoney(t.vatTotal),
});

/** The one city the shop delivers to. */
export const CITY = 'Addis Ababa';

/** "Behind Edna Mall, House 12, Bole, Addis Ababa" */
export const placeOf = (a: { line1: string; landmark: string; subCity: string }) =>
  [a.line1, a.landmark, a.subCity, CITY].join(', ');

const METHOD_NAMES: Record<string, string> = {
  TELEBIRR: 'Telebirr',
  CBE_BIRR: 'CBE Birr',
  MPESA: 'M-PESA',
  GIFT_CARD: 'Gift card',
};
export const methodName = (method: string) => METHOD_NAMES[method] ?? method;

const STATUS: Record<string, string> = {
  PENDING_PAYMENT: 'Waiting for your payment',
  APPROVED: 'Order received',
  IN_FULFILMENT: 'Being packed',
  SHIPPED: 'On its way',
  DELIVERED: 'Delivered',
  CLOSED: 'Delivered',
  CANCELLED: 'Cancelled',
  EXPIRED: 'Not paid in time',
};
export const statusOf = (status: string) => STATUS[status] ?? 'Order received';

const RETURN_STATUS: Record<string, string> = {
  REQUESTED: 'Waiting for our answer',
  APPROVED: 'Approved',
  REJECTED: 'Not accepted',
  PICKUP_BOOKED: 'Pickup booked',
  IN_TRANSIT: 'On its way back to us',
  RECEIVED: 'Back with us',
  INSPECTED: 'Checked',
  REFUND_PENDING: 'Refund on its way',
  REFUNDED: 'Refunded',
  REFUND_DENIED: 'Not refunded',
  LOST: 'Lost on its way back',
  EXPIRED: 'Not sent back in time',
};
export const returnStatusOf = (status: string) => RETURN_STATUS[status] ?? 'In progress';

/** When the parcel comes, or came. */
export function arrivalOf({
  delivery,
  status,
  window,
  lines,
}: Pick<Order, 'delivery' | 'status' | 'window' | 'lines'>): string | null {
  if (delivery?.deliveredAt) return `Delivered ${dayOf(delivery.deliveredAt)}`;
  if (['CANCELLED', 'EXPIRED'].includes(status) || lines.length === 0) return null;
  return delivery ? windowOf(delivery.windowStart, delivery.windowEnd) : windowOf(window.startsAt, window.endsAt);
}

const STEPS: Record<string, string> = {
  'order.placed': 'Order placed',
  'order.approved': 'Payment received',
  'order.picking-started': 'Being packed',
  'order.packed': 'Packed',
  'order.shipped': 'Handed to the courier',
  'delivery.out': 'Out for delivery',
  'delivery.failed': 'We couldn’t deliver it',
  'order.delivered': 'Delivered',
  'order.lines-cancelled': 'Part of it cancelled',
  'order.cancelled': 'Cancelled',
  'order.expired': 'Not paid in time',
  'return.requested': 'Return asked for',
  'refund.paid': 'Refund paid',
};
export const stepsOf = (order: Pick<Order, 'timeline'>) =>
  order.timeline.flatMap(({ eventType, occurredAt }) =>
    STEPS[eventType] ? [{ name: STEPS[eventType], at: occurredAt }] : [],
  );

const JUST_PLACED = 'order-just-placed';

/** Remembers, in this tab, that this order has just been placed. */
export function markPlaced(orderId: string) {
  try {
    sessionStorage.setItem(JUST_PLACED, orderId);
  } catch {}
}

/** Whether this order has just been placed: true only the first time it is asked. */
export function takePlaced(orderId: string) {
  try {
    if (sessionStorage.getItem(JUST_PLACED) !== orderId) return false;
    sessionStorage.removeItem(JUST_PLACED);
    return true;
  } catch {
    return false;
  }
}
