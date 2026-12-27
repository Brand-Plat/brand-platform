// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it } from 'vitest';
import { addressOf, afternoon, cartOf, nextDay, orderOf, sessionOf } from '@/components/checkout/testing/checkout-data';
import {
  alerts,
  closeBrowser,
  control,
  find,
  has,
  isDisabled,
  nth,
  openBrowser,
  pageText,
  press,
  replyTo,
  sentTo,
  show,
} from '@/components/checkout/testing/screen-rig';
import { readAgain } from '@/lib/client/bag';
import { chosen } from '@/lib/client/checkout';
import CheckoutAddress from './checkout-address';

const ADDRESSES = 'GET /api/me/addresses';
const OPEN = 'POST /api/checkout-sessions';
const two = [addressOf('a', { label: 'Home' }), addressOf('b')];

async function open(items: object[] = two) {
  replyTo(ADDRESSES, { status: 200, body: { items } });
  replyTo(OPEN, { status: 201, body: sessionOf('session-1') });
  await show(<CheckoutAddress />);
}
const radios = (name: string) => [...document.querySelectorAll<HTMLInputElement>(`[name="${name}"]`)];

beforeEach(async () => {
  openBrowser('/checkout/address/');
  replyTo('GET /api/carts/current', { status: 200, body: cartOf({}) });
  await readAgain();
});
afterEach(closeBrowser);

it('offers the addresses and the times of the first day, and goes on to payment', async () => {
  await open();
  expect(radios('address').map((r) => r.checked)).toEqual([true, false]);
  expect(radios('window').map((r) => r.checked)).toEqual([true, false]);
  expect(control('Continue to payment').getAttribute('href')).toBe('/checkout/payment/');
});

it('opens the checkout again for another address and a time on another day', async () => {
  await open();
  await press(nth('[name="address"]', 1));
  await press('Wed 6 Jan');
  await press(nth('[name="window"]', 0));
  expect(sentTo(OPEN).at(-1)?.body).toEqual({ addressId: 'b', deliveryWindow: nextDay });
  expect(chosen()).toEqual({ addressId: 'b', window: nextDay });
});

it('shows only the times of the day that is looked at', async () => {
  await open();
  await press('Wed 6 Jan');
  expect(radios('window').map((r) => r.checked)).toEqual([false]);
});

it('opens the checkout again for another time on the same day', async () => {
  await open();
  await press(nth('[name="window"]', 1));
  expect(sentTo(OPEN).at(-1)?.body).toEqual({ addressId: 'a', deliveryWindow: afternoon });
});

it('cannot go on while the checkout is refused', async () => {
  replyTo(ADDRESSES, { status: 200, body: { items: two } });
  replyTo(OPEN, { status: 422, body: { detail: 'We do not deliver there.' } });
  await show(<CheckoutAddress />);
  expect(alerts()).toEqual(['We do not deliver there.']);
  expect(isDisabled('Continue to payment')).toBe(true);
  expect(has('.times')).toBe(false);
});

it('says so when there is no address yet', async () => {
  await open([]);
  expect(pageText()).toContain('You haven’t saved an address yet.');
  expect(() => control('Add address')).toThrow();
});

it('opens an empty form to add the first address', async () => {
  await open([]);
  await press('Add an address');
  expect(find('.form-dialog h2').textContent).toBe('Where should it go?');
});

it('opens the address that is to be edited', async () => {
  await open();
  await press('Edit the address for Test b');
  expect(find<HTMLInputElement>('[name="recipientName"]').value).toBe('Test b');
});

it('chooses an address once it has been edited', async () => {
  await open();
  await press('Edit the address for Test b');
  replyTo('PATCH /api/me/addresses/b', { status: 200, body: { addressId: 'b' } });
  await press('Save address');
  expect(sentTo(OPEN).at(-1)?.body).toMatchObject({ addressId: 'b' });
  expect(radios('address').map((r) => r.checked)).toEqual([false, true]);
});

it('only shows where an order that is already placed goes', async () => {
  openBrowser('/checkout/address/?order=order-1');
  replyTo('GET /api/orders/order-1', { status: 200, body: orderOf('order-1') });
  await show(<CheckoutAddress />);
  expect(pageText()).toContain('Test Street 1, Test Landmark, Bole, Addis Ababa');
  expect(control('Back to your order').getAttribute('href')).toBe('/checkout/done/?order=order-1');
  expect(radios('address')).toEqual([]);
});
