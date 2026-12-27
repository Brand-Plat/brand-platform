const money = (amountMinor: number) => ({ amountMinor, currency: 'ETB' });
export const morning = { startsAt: '2027-01-05T06:00:00Z', endsAt: '2027-01-05T09:00:00Z' };
export const afternoon = { startsAt: '2027-01-05T11:00:00Z', endsAt: '2027-01-05T14:00:00Z' };
export const nextDay = { startsAt: '2027-01-06T06:00:00Z', endsAt: '2027-01-06T09:00:00Z' };

const totals = (total: number) => ({
  itemsGross: money(100_000),
  discount: money(0),
  delivery: money(0),
  giftCard: money(100_000 - total),
  total: money(total),
  vatTotal: money(0),
});

const line = {
  offerId: 'offer-1',
  slug: 'test-shirt',
  brand: 'Test Brand',
  title: 'Test Shirt',
  image: null,
  colour: 'Blue',
  sizeLabel: 'M',
  unitPrice: money(100_000),
  compareAt: null,
  lineTotal: money(100_000),
  quantity: 1,
  maxQuantity: 5,
};

export const cartOf = (...lines: Partial<typeof line>[]) => ({
  lines: lines.map((change) => ({ ...line, ...change })),
  giftCardLines: [],
  itemCount: lines.length,
  totals: totals(100_000),
  promo: null,
  giftCard: null,
  freeDeliveryFrom: null,
});

export const sessionOf = (id: string, total = 100_000) => ({
  checkoutSessionId: id,
  lines: [line],
  totals: totals(total),
  delivery: { windows: [morning, afternoon, nextDay], earliestWindow: morning },
  paymentMethods: [{ method: 'TELEBIRR', available: true }],
  policyVersionIds: ['terms-1'],
  seller: { name: 'Test Seller', address: 'Test Street', tinMasked: '***1' },
});

export const addressOf = (addressId: string, change: object = {}) => ({
  addressId,
  recipientName: `Test ${addressId}`,
  contactPhoneMasked: '+251 9** *** *01',
  line1: 'Test Street 1',
  landmark: 'Test Landmark',
  subCity: 'Bole',
  label: null,
  isDefault: false,
  pin: { lat: 9.5, lng: 38.5 },
  ...change,
});

export const orderOf = (orderId: string) => ({
  orderId,
  status: 'APPROVED',
  lines: [{ ...line, orderLineId: 'line-1' }],
  giftCards: [],
  totals: totals(100_000),
  address: addressOf('placed'),
  delivery: null,
  window: morning,
  payment: { method: 'MPESA' },
  timeline: [],
});
