// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it } from 'vitest';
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
  show,
  wentTo,
} from '@/components/checkout/testing/screen-rig';
import CheckoutPay from './checkout-pay';

const READ = 'GET /api/demo/payments/intent%2F1';
const PAY = 'POST /api/demo/payments/intent%2F1';
const payment = { orderId: 'order 1', orderNo: 'T-1', method: 'MPESA', amountMinor: 250_000, status: 'PENDING' };

async function open() {
  replyTo(READ, { status: 200, body: payment });
  await show(<CheckoutPay intentId="intent/1" />);
}

beforeEach(() => openBrowser('/checkout/pay/intent-1'));
afterEach(closeBrowser);

it('shows what is to be paid', async () => {
  await open();
  expect(find('h1').textContent).toBe('Br 2,500');
  expect(pageText()).toContain('Order T-1 with M-PESA.');
});

it.each([
  ['Pay now', 'PAID'],
  ['Refuse the payment', 'UNPAID'],
  ['Give no answer', 'SILENT'],
])('"%s" sends %s and goes on to the order', async (button, outcome) => {
  await open();
  replyTo(PAY, { status: 204 });
  await press(button);
  expect(sentTo(PAY).map((s) => s.body)).toEqual([{ outcome }]);
  expect(wentTo()).toEqual(['go /checkout/done/?order=order%201']);
});

const buttons = () => [...document.querySelectorAll('button')].map((b) => b.disabled);

it('sends once, and holds every button while the answer is out', async () => {
  await open();
  holdBack(PAY);
  const pay = control('Pay now');
  await press(pay);
  await press(pay);
  expect(sentTo(PAY)).toHaveLength(1);
  expect(buttons()).toEqual([true, true, true]);
  expect(control('One moment')).toBe(pay);
});

it('keeps the buttons held once the wallet has answered', async () => {
  await open();
  replyTo(PAY, { status: 204 });
  await press('Pay now');
  expect(buttons()).toEqual([true, true, true]);
});

it.each([
  ['the reason it gives', { detail: 'Already paid.' }, 'Already paid.'],
  ['a general line when it gives none', {}, 'Something went wrong. Try again.'],
])('stays, with %s, when the wallet refuses', async (_, body, message) => {
  await open();
  replyTo(PAY, { status: 409, body });
  await press('Pay now');
  expect(alerts()[0]).toContain(message);
  expect(control('Your orders').getAttribute('href')).toBe('/myaccount/orders/');
  expect(isDisabled('Pay now')).toBe(false);
  expect(wentTo()).toEqual([]);
});

it('stays when the wallet cannot be reached', async () => {
  await open();
  loseConnection(PAY);
  await press('Pay now');
  expect(alerts()[0]).toContain('We can’t reach the wallet. Try again.');
  expect(isDisabled('Pay now')).toBe(false);
});

it('clears the last refusal while it tries again', async () => {
  await open();
  loseConnection(PAY);
  await press('Pay now');
  holdBack(PAY);
  await press('Pay now');
  expect(alerts()).toEqual([]);
});

it('offers no payment it does not know', async () => {
  replyTo(READ, { status: 404, body: {} });
  await show(<CheckoutPay intentId="intent/1" />);
  expect(alerts()[0]).toContain('We don’t know this payment.');
  expect(has('button')).toBe(false);
});
