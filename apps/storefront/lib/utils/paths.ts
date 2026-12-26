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
