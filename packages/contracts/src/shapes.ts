import { z } from 'zod';
import { id, money, timestamp } from './fields.ts';

export const address = z.looseObject({
  recipientName: z.string(),
  contactPhoneMasked: z.string(),
  line1: z.string(),
  landmark: z.string(),
  subCity: z.string(),
  zoneKey: z.string(),
});
export const cartLines = z.array(
  z.looseObject({
    offerId: id,
    variantId: id,
    productId: id,
    slug: z.string(),
    title: z.string(),
    brand: z.string(),
    colour: z.string(),
    sizeLabel: z.string(),
    image: z.string().nullable(),
    quantity: z.int(),
    maxQuantity: z.int(),
    unitPrice: money,
    compareAt: money.nullable(),
    discount: money,
    lineTotal: money,
    available: z.boolean(),
  }),
);
export const cartTotals = z.looseObject({
  itemsGross: money,
  discount: money,
  delivery: money,
  giftCard: money,
  total: money,
});
export const cartPromo = z.looseObject({ code: z.string(), explanationLines: z.array(z.string()) });
export const cart = z.looseObject({
  cartId: id,
  lines: cartLines,
  totals: cartTotals,
  promo: cartPromo.nullable(),
  giftCard: z.looseObject({ giftCardId: id, maskedCode: z.string(), applied: money }).nullable(),
  giftCardLines: z.array(
    z.looseObject({ lineId: id, amount: money, recipientPhoneMasked: z.string(), message: z.string().nullable() }),
  ),
  itemCount: z.int(),
  freeDeliveryFrom: money.nullable(),
});
export const orderTotals = z.looseObject({
  itemsGross: money,
  discount: money,
  delivery: money,
  giftCard: money,
  total: money,
  vatTotal: money,
});
export const orderLines = z.array(
  z.looseObject({
    orderLineId: id,
    offerId: id.nullable(),
    variantId: id.nullable(),
    slug: z.string().nullable(),
    title: z.string(),
    brand: z.string(),
    colour: z.string(),
    sizeLabel: z.string(),
    sku: z.string(),
    image: z.string().nullable(),
    quantity: z.int(),
    unitPrice: money,
    discount: money,
    lineGross: money,
    status: z.string(),
    refunded: money,
  }),
);
export const orderDelivery = z.looseObject({
  deliveryId: id,
  status: z.string(),
  partner: z.string(),
  trackingNo: z.string(),
  windowStart: timestamp,
  windowEnd: timestamp,
  attempts: z.int(),
  deliveredAt: timestamp.nullable(),
});
export const task = z.looseObject({
  taskId: id,
  taskNo: z.string(),
  type: z.string(),
  status: z.string(),
  orderRef: z.string().nullable(),
  refId: id.nullable(),
  zoneKey: z.string().nullable(),
  dueAt: timestamp,
  lockedBy: z.string().nullable(),
  lockedById: id.nullable(),
  lineCount: z.int(),
  unitCount: z.int(),
  doneCount: z.int(),
  priority: z.int(),
  note: z.string().nullable(),
  lines: z.array(
    z.looseObject({
      lineId: id,
      offerId: id.nullable(),
      title: z.string(),
      brand: z.string(),
      sizeLabel: z.string(),
      colour: z.string(),
      sku: z.string(),
      gtin: z.string().nullable(),
      binCode: z.string().nullable(),
      image: z.string().nullable(),
      quantity: z.int(),
      doneQuantity: z.int(),
    }),
  ),
});
export const tasks = z.array(
  z.looseObject({
    taskId: id,
    taskNo: z.string(),
    type: z.string(),
    status: z.string(),
    orderRef: z.string().nullable(),
    refId: id.nullable(),
    zoneKey: z.string().nullable(),
    dueAt: timestamp,
    lockedBy: z.string().nullable(),
    lockedById: id.nullable(),
    lineCount: z.int(),
    unitCount: z.int(),
    doneCount: z.int(),
    priority: z.int(),
    note: z.string().nullable(),
    lines: z.array(
      z.looseObject({
        lineId: id,
        offerId: id.nullable(),
        title: z.string(),
        brand: z.string(),
        sizeLabel: z.string(),
        colour: z.string(),
        sku: z.string(),
        gtin: z.string().nullable(),
        binCode: z.string().nullable(),
        image: z.string().nullable(),
        quantity: z.int(),
        doneQuantity: z.int(),
      }),
    ),
  }),
);
export const notificationRows = z.array(
  z.looseObject({
    deliveryId: id,
    templateKey: z.string(),
    channel: z.string(),
    destinationMasked: z.string(),
    state: z.string(),
    provider: z.string(),
    text: z.string().nullable(),
    createdAt: timestamp,
  }),
);
