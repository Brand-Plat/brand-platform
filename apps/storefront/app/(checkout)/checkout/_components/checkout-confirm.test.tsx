// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it } from 'vitest';
import { addressOf, cartOf, orderOf, sessionOf } from '@/components/checkout/testing/checkout-data';
import {
  alerts,
  closeBrowser,
  control,
  find,
  has,
  holdBack,
  isDisabled,
  loseConnection,
  openBrowser,
  pageText,
  press,
  replyTo,
  sentTo,
  settle,
  show,
  type,
  wentTo,
} from '@/components/checkout/testing/screen-rig';
import { readAgain } from '@/lib/client/bag';
import { choose, chosen } from '@/lib/client/checkout';
import { takePlaced } from '@/lib/client/orders';
import CheckoutConfirm from './checkout-confirm';

const ORDER = 'POST /api/orders';
const ADDRESSES = 'GET /api/me/addresses';
const OPEN = 'POST /api/checkout-sessions';
const PROVE = 'POST /api/step-up-verifications';
const placed = (redirectUrl: string | null) => ({
  status: 201,
  body: { orderId: 'order-1', payment: { redirectUrl } },
});
const refusal = (code: string) => ({ status: 409, body: { code, detail: `Refused: ${code}` } });

async function open(giftCard?: number) {
  replyTo(ADDRESSES, { status: 200, body: { items: [addressOf('a')] } });
  replyTo(OPEN, { status: 201, body: sessionOf('session-1', giftCard) });
  await show(<CheckoutConfirm />);
}

async function proveIt() {
  replyTo('POST /api/otp-challenges', { status: 201, body: { challengeId: 'challenge-1', resendAfterSeconds: 30 } });
  await type('#phone', '0911000001');
  await press('Send me a code');
  await type('#passcode', '123456');
  await press('Continue');
}

beforeEach(async () => {
  openBrowser('/checkout/confirm/');
  replyTo('GET /api/carts/current', { status: 200, body: cartOf({}) });
  await readAgain();
});
afterEach(closeBrowser);

it('places the order for this checkout with the chosen wallet, and goes to pay', async () => {
  choose({ method: 'CBE_BIRR' });
  await open();
  replyTo(ORDER, placed('/checkout/pay/intent-1'));
  await press('Pay with CBE Birr');
  expect(sentTo(ORDER)).toHaveLength(1);
  expect(sentTo(ORDER)[0]?.key).toEqual(expect.any(String));
  expect(sentTo(ORDER)[0]?.body).toMatchObject({
    checkoutSessionId: 'session-1',
    paymentMethod: 'CBE_BIRR',
    policyVersionIds: ['terms-1'],
  });
  expect(wentTo()).toEqual(['go /checkout/pay/intent-1']);
  expect(chosen()).toEqual({});
  expect(takePlaced('order-1')).toBe(true);
});

it('names the gift card as the payment when it covers everything', async () => {
  await open(100_000);
  expect(pageText()).toContain('Payment methodEditGift card');
});

it('goes to the order when there is nothing left to pay', async () => {
  await open(100_000);
  replyTo(ORDER, placed(null));
  await press('Place your order');
  expect(wentTo()).toEqual(['go /checkout/done/?order=order-1']);
});

it('sends one order however often it is pressed, and holds the buttons', async () => {
  await open();
  holdBack(ORDER);
  const [first, second] = document.querySelectorAll<HTMLButtonElement>('[data-buy-now]');
  first?.click();
  second?.click();
  await settle();
  expect(sentTo(ORDER)).toHaveLength(1);
  expect([first?.disabled, second?.disabled]).toEqual([true, true]);
  expect(control('Placing your order')).toBe(first);
});

it('keeps the button held once the order is placed', async () => {
  await open();
  replyTo(ORDER, placed('/pay'));
  await press('Pay with Telebirr');
  expect(isDisabled('Placing your order')).toBe(true);
});

it.each([
  ['PAYMENT_METHOD_UNAVAILABLE', 1],
  ['CART_PRICE_CHANGED', 2],
  ['CHECKOUT_REVIEW_REQUIRED', 2],
  ['STOCK_INSUFFICIENT', 2],
])('after %s says why, frees the button, and has read the checkout %i time(s)', async (code, reads) => {
  await open();
  replyTo(ORDER, refusal(code));
  await press('Pay with Telebirr');
  expect(alerts()).toEqual([`Refused: ${code}`]);
  expect(isDisabled('Pay with Telebirr')).toBe(false);
  expect([sentTo(ADDRESSES).length, sentTo(OPEN).length]).toEqual([reads, reads]);
  expect(wentTo()).toEqual([]);
  expect(chosen().addressId).toBe('a');
});

it('says so when the server cannot be reached', async () => {
  await open();
  loseConnection(ORDER);
  await press('Pay with Telebirr');
  expect(alerts()).toEqual(['We can’t reach the server. Check your connection and try again.']);
});

it('clears the last refusal while it tries again', async () => {
  await open();
  loseConnection(ORDER);
  await press('Pay with Telebirr');
  holdBack(ORDER);
  await press('Pay with Telebirr');
  expect(alerts()).toEqual([]);
});

it('today sends a new key on each press and always says the total was reviewed (T0-049 changes both)', async () => {
  await open();
  loseConnection(ORDER);
  await press('Pay with Telebirr');
  await press('Pay with Telebirr');
  expect(new Set(sentTo(ORDER).map((s) => s.key)).size).toBe(2);
  expect(sentTo(ORDER).map((s) => s.body)).toEqual(
    Array(2).fill(expect.objectContaining({ reviewAcknowledged: true })),
  );
});

it('asks for a code for a large order', async () => {
  await open();
  replyTo(ORDER, refusal('RISK_STEP_UP_REQUIRED'));
  await press('Pay with Telebirr');
  expect(alerts()).toEqual([]);
  expect(find('[role="dialog"]').getAttribute('aria-label')).toBe('Confirm it’s you');
});

it('places a large order by itself once the code is right', async () => {
  await open();
  replyTo(ORDER, refusal('RISK_STEP_UP_REQUIRED'), placed('/checkout/pay/intent-1'));
  await press('Pay with Telebirr');
  replyTo(PROVE, { status: 200, body: {} });
  await proveIt();
  expect(sentTo('POST /api/otp-challenges')[0]?.body).toMatchObject({ purpose: 'STEP_UP' });
  expect(sentTo(PROVE)).toEqual([
    {
      route: PROVE,
      key: expect.any(String),
      body: { checkoutSessionId: 'session-1', challengeId: 'challenge-1', code: '123456' },
    },
  ]);
  expect(sentTo(ORDER)).toHaveLength(2);
  expect(wentTo()).toEqual(['go /checkout/pay/intent-1']);
});

it('places nothing when the code is wrong', async () => {
  await open();
  replyTo(ORDER, refusal('RISK_STEP_UP_REQUIRED'));
  await press('Pay with Telebirr');
  replyTo(PROVE, refusal('OTP_INVALID'));
  await proveIt();
  expect(alerts()).toEqual(['Refused: OTP_INVALID']);
  expect(has('[role="dialog"]')).toBe(true);
  expect(sentTo(ORDER)).toHaveLength(1);
});

it('cannot be paid while the checkout could not be opened', async () => {
  replyTo(ADDRESSES, { status: 200, body: { items: [addressOf('a')] } });
  replyTo(OPEN, refusal('CHECKOUT_CLOSED'));
  await show(<CheckoutConfirm />);
  expect(alerts()).toEqual(['Refused: CHECKOUT_CLOSED']);
  expect(isDisabled('Pay with Telebirr')).toBe(true);
});

it('goes back for an address when there is none', async () => {
  replyTo(ADDRESSES, { status: 200, body: { items: [] } });
  await show(<CheckoutConfirm />);
  expect(wentTo()).toEqual(['replace /checkout/address/']);
});

it('removes an item, then opens the checkout again', async () => {
  await open();
  replyTo('PUT /api/carts/current/lines/offer-1', { status: 200, body: cartOf({ offerId: 'offer-2' }) });
  await press('Remove item');
  expect(sentTo('PUT /api/carts/current/lines/offer-1')[0]?.body).toEqual({ quantity: 0 });
  expect(sentTo(OPEN)).toHaveLength(2);
});

it('only shows an order that is already placed', async () => {
  openBrowser('/checkout/confirm/?order=order-1');
  replyTo('GET /api/orders/order-1', { status: 200, body: orderOf('order-1') });
  await show(<CheckoutConfirm />);
  expect(pageText()).toContain('M-PESA');
  expect(control('Back to your order').getAttribute('href')).toBe('/checkout/done/?order=order-1');
  expect(() => control('Edit delivery address')).toThrow();
  expect(() => control('Remove item')).toThrow();
  expect(has('[data-buy-now], .voucher')).toBe(false);
  expect(sentTo(ADDRESSES)).toEqual([]);
});
