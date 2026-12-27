/** The checkout's pages, in the order a customer sees them. */
export const CHECKOUT = {
  address: '/checkout/address/',
  payment: '/checkout/payment/',
  confirm: '/checkout/confirm/',
  done: '/checkout/done/',
} as const;

/** The page that follows an order once it is placed. */
export const doneHref = (orderId: string) => `${CHECKOUT.done}?order=${encodeURIComponent(orderId)}`;

export const POLICY = {
  terms: '/brand-terms/',
  privacy: '/brand-privacy-policy/',
  returns: '/faq/return-policy-and-conditions.html',
} as const;

export const CART = '/cart';

/** The page of items like the one with this SKU. */
export const similarItemsHref = (sku: string) => `/reco-catalog/${encodeURIComponent(sku)}/`;

/** The address that answers with the sizes of the product at `path`. */
export const cardSizesHref = (path: string) => `/api/card-sizes?p=${encodeURIComponent(path)}`;
