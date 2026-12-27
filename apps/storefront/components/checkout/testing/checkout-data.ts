import type { Answer, Item } from '@repo/api-client';

type Cart = Answer<'getCart'>;
type CartLine = Cart['lines'][number];
type Session = Answer<'createCheckoutSession'>;
type Order = Answer<'getMyOrder'>;
type Address = Item<'listAddresses'>;

/** The moment the screens under test live in; the delivery windows below follow it. */
export const NOW = '2027-01-04T09:00:00Z';
export const morning = { startsAt: '2027-01-05T06:00:00Z', endsAt: '2027-01-05T09:00:00Z' };
export const afternoon = { startsAt: '2027-01-05T11:00:00Z', endsAt: '2027-01-05T14:00:00Z' };
export const nextDay = { startsAt: '2027-01-06T06:00:00Z', endsAt: '2027-01-06T09:00:00Z' };

const money = (amountMinor: number) => ({ amountMinor, currency: 'ETB' as const });
const NOTHING = money(0);

function lineOf(change: Partial<CartLine> = {}): CartLine {
  const line = {
    offerId: 'offer-1',
    variantId: 'variant-1',
    productId: 'product-1',
    slug: 'test-shirt',
    brand: 'Test Brand',
    title: 'Test Shirt',
    image: null,
    colour: 'Blue',
    sizeLabel: 'M',
    unitPrice: money(100_000),
    compareAt: null,
    discount: NOTHING,
    quantity: 1,
    maxQuantity: 5,
    available: true,
    ...change,
  };
  return { lineTotal: money(line.unitPrice.amountMinor * line.quantity), ...line };
}

function totalsOf(lines: CartLine[], giftCard = 0) {
  const items = lines.reduce((sum, line) => sum + line.lineTotal.amountMinor, 0);
  return {
    itemsGross: money(items),
    discount: NOTHING,
    delivery: NOTHING,
    giftCard: money(giftCard),
    total: money(items - giftCard),
    vatTotal: NOTHING,
  };
}

export function cartOf(...changes: Partial<CartLine>[]): Cart {
  const lines = changes.map(lineOf);
  return {
    cartId: 'cart-1',
    lines,
    giftCardLines: [],
    itemCount: lines.reduce((count, line) => count + line.quantity, 0),
    totals: totalsOf(lines),
    promo: null,
    giftCard: null,
    freeDeliveryFrom: null,
  };
}

const wallet = (method: string, name: string) => ({ method, name, available: true, walletLimit: null });

/** A checkout for one shirt, of which a gift card pays `giftCard`. */
export function sessionOf(checkoutSessionId: string, giftCard = 0): Session {
  const lines = [lineOf()];
  return {
    checkoutSessionId,
    expiresAt: '2027-01-04T09:30:00Z',
    lines,
    totals: totalsOf(lines, giftCard),
    delivery: { zoneKey: 'bole', fee: NOTHING, windows: [morning, afternoon, nextDay], earliestWindow: morning },
    paymentMethods: [wallet('TELEBIRR', 'Telebirr'), wallet('MPESA', 'M-PESA')],
    policyVersionIds: ['terms-1'],
    returnPolicyPage: 'returns',
    seller: { name: 'Test Seller', address: 'Test Street', tinMasked: '***1' },
  };
}

export const addressOf = (addressId: string, change: Partial<Address> = {}): Address => ({
  addressId,
  recipientName: `Test ${addressId}`,
  contactPhoneMasked: '+251 9** *** *01',
  line1: 'Test Street 1',
  landmark: 'Test Landmark',
  subCity: 'Bole',
  label: null,
  isDefault: false,
  pin: { lat: 9.5, lng: 38.5 },
  zoneKey: 'bole',
  ...change,
});

/** An order for one shirt, paid with M-PESA and due in the morning. */
export function orderOf(orderId: string): Order {
  const { lineTotal, discount, unitPrice, ...line } = lineOf();
  return {
    orderId,
    orderNo: 'T-1',
    status: 'APPROVED',
    placedAt: NOW,
    lines: [
      {
        ...line,
        orderLineId: 'line-1',
        sku: 'sku-1',
        unitPrice,
        discount,
        lineGross: lineTotal,
        status: 'APPROVED',
        refunded: NOTHING,
      },
    ],
    giftCards: [],
    totals: totalsOf([lineOf()]),
    address: addressOf('placed'),
    delivery: null,
    window: morning,
    payment: { intentId: 'intent-1', method: 'MPESA', status: 'CONFIRMED', expiresAt: null },
    timeline: [],
    returnWindowEndsAt: null,
    canCancel: true,
    canReturn: false,
    returns: [],
  };
}
