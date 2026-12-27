// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it } from 'vitest';
import { readAgain } from '@/lib/client/bag';
import { cartOf } from './testing/checkout-data';
import {
  closeBrowser,
  control,
  find,
  has,
  holdBack,
  openBrowser,
  pageText,
  press,
  replyTo,
  sentTo,
  show,
  type,
} from './testing/screen-rig';
import Voucher from './voucher';

const CART = 'GET /api/carts/current';
const PROMO = 'PUT /api/carts/current/promo-code';
const CARDS = 'GET /api/me/gift-cards';
const PAY_WITH = 'PUT /api/carts/current/gift-card-payment';
const withPromo = { ...cartOf({}), promo: { code: 'TEST10', explanationLines: ['10% off'] } };
const card = (giftCardId: string, status: string, amountMinor: number) => ({
  giftCardId,
  status,
  maskedCode: `**** ${giftCardId}`,
  balance: { amountMinor, currency: 'ETB' },
});
let changes = 0;

async function open(cart: object = cartOf({})) {
  replyTo(CART, { status: 200, body: cart });
  await readAgain();
  await show(<Voucher id="code" onChange={() => (changes += 1)} />);
  await press('Vouchers and gift cards');
}

beforeEach(() => {
  openBrowser('/checkout/payment/');
  changes = 0;
});
afterEach(closeBrowser);

it('sends a code once while the answer is still out', async () => {
  await open();
  holdBack(PROMO);
  await type('#code', ' test10 ');
  await press('Apply');
  await press('Apply');
  expect(sentTo(PROMO).map((s) => s.body)).toEqual([{ code: 'test10' }]);
  expect(changes).toBe(0);
});

it('uses a code, empties the field and tells the screen', async () => {
  await open();
  const give = holdBack(PROMO);
  await type('#code', 'test10');
  await press('Apply');
  await give(200, { cart: withPromo });
  expect(find<HTMLInputElement>('#code').value).toBe('');
  expect(find('.voucher__used').textContent).toContain('10% off');
  expect(changes).toBe(1);
});

it('keeps a refused code, says why, and still tells the screen', async () => {
  await open();
  replyTo(PROMO, { status: 422, body: { detail: 'This code has ended.' } });
  await type('#code', 'OLD');
  await press('Apply');
  expect(find('#code-note').textContent).toBe('This code has ended.');
  expect(find<HTMLInputElement>('#code').value).toBe('OLD');
  expect(changes).toBe(1);
});

it('drops the refusal once another code is typed', async () => {
  await open();
  replyTo(PROMO, { status: 422, body: { detail: 'This code has ended.' } });
  await type('#code', 'OLD');
  await press('Apply');
  await type('#code', 'NEW');
  expect(pageText()).toContain('Gift cards pay for fashion');
});

it('sends nothing without a code', async () => {
  await open();
  await type('#code', '  ');
  await press('Apply');
  expect(sentTo(PROMO)).toEqual([]);
  expect(control('Apply').getAttribute('aria-disabled')).toBe('true');
});

async function openWithCards() {
  replyTo(CARDS, {
    status: 200,
    body: {
      items: [
        card('one', 'CLAIMED', 500),
        card('two', 'PARTIALLY_USED', 700),
        card('empty', 'CLAIMED', 0),
        card('off', 'VOIDED', 900),
      ],
    },
  });
  await open({ ...cartOf({}), giftCard: { giftCardId: 'one' } });
}

it('offers only the gift cards that can still pay', async () => {
  await openWithCards();
  expect([...document.querySelectorAll('.voucher__cards li button')].map((b) => b.textContent)).toEqual([
    'Don’t use',
    'Use',
  ]);
});

it('stops using a gift card, and uses another', async () => {
  await openWithCards();
  replyTo(PAY_WITH, { status: 200, body: {} });
  await press('Don’t use');
  await press('Use');
  expect(sentTo(PAY_WITH).map((s) => s.body)).toEqual([
    { giftCardId: 'one', amount: { amountMinor: 0, currency: 'ETB' } },
    { giftCardId: 'two' },
  ]);
  expect(changes).toBe(2);
});

it('takes a used code off again', async () => {
  await open(withPromo);
  replyTo('DELETE /api/carts/current/promo-code', { status: 200, body: { cart: cartOf({}) } });
  await press('Remove');
  expect(has('.voucher__used')).toBe(false);
  expect(changes).toBe(1);
});
