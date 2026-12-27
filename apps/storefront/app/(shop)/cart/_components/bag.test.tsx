// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it } from 'vitest';
import { cartOf } from '@/components/checkout/testing/checkout-data';
import {
  closeBrowser,
  control,
  find,
  has,
  openBrowser,
  pageText,
  press,
  replyTo,
  sentTo,
  settle,
  show,
  wentTo,
} from '@/components/checkout/testing/screen-rig';
import { readAgain } from '@/lib/client/bag';
import { favouriteItems } from '@/lib/client/favourites';
import Bag from './bag';

const LINE = 'PUT /api/carts/current/lines/offer-1';

async function open(cart: object) {
  replyTo('GET /api/carts/current', { status: 200, body: cart });
  await readAgain();
  await show(<Bag wall={[]} home="/women-home" />);
}
const checkoutLink = () => find('[data-id="proceed-to-checkout-button"]').getAttribute('href');

beforeEach(() => openBrowser('/cart/'));
afterEach(closeBrowser);

it('says so when the bag cannot be read', async () => {
  await show(<Bag wall={[]} home="/women-home" />);
  expect(pageText()).toContain('We can’t reach your bag');
});

it('reads the bag again when asked', async () => {
  await show(<Bag wall={[]} home="/women-home" />);
  replyTo('GET /api/carts/current', { status: 200, body: cartOf({}) });
  await press('Try again');
  expect(find('h1').textContent).toBe('Your bag (1 item)');
});

it('counts what is in it, here and in the title of the page', async () => {
  await open(cartOf({}, { offerId: 'offer-2', title: 'Test Shoe' }));
  expect(find('h1').textContent).toBe('Your bag (2 items)');
  expect(document.title).toBe('Your bag (2 items)');
  expect(checkoutLink()).toBe('/checkout/address/');
});

it('puts its title back when something else changes it', async () => {
  await open(cartOf({}));
  document.title = 'Something else';
  await settle();
  expect(document.title).toBe('Your bag (1 item)');
});

it('sends a signed-out visitor through sign-in to the checkout', async () => {
  openBrowser('/cart/', false);
  await open(cartOf({}));
  expect(checkoutLink()).toBe('/login?target=%2Fcheckout%2Faddress%2F');
});

it('removes an item', async () => {
  await open(cartOf({ quantity: 2 }));
  replyTo(LINE, { status: 200, body: cartOf() });
  await press('Remove item');
  expect(sentTo(LINE).map((s) => s.body)).toEqual([{ quantity: 0 }]);
  expect(has('[data-id="empty-cart"]')).toBe(true);
});

it('puts a removed item back when asked', async () => {
  await open(cartOf({ quantity: 2 }));
  replyTo(LINE, { status: 200, body: cartOf() }, { status: 200, body: cartOf({ quantity: 2 }) });
  await press('Remove item');
  await press('Undo');
  expect(sentTo(LINE).map((s) => s.body)).toEqual([{ quantity: 0 }, { quantity: 2 }]);
  expect(pageText()).toContain('Back in your bag');
  expect(has('.bag-item')).toBe(true);
});

it('offers no undo when an item could not be removed', async () => {
  await open(cartOf({}));
  replyTo(LINE, { status: 500, body: { detail: 'Not now.' } });
  await press('Remove item');
  expect(pageText()).toContain('Not now.');
  expect(() => control('Undo')).toThrow();
});

it('moves an item to the favourites', async () => {
  await open(cartOf({}));
  replyTo(LINE, { status: 200, body: cartOf() });
  await press('Move to favourites');
  expect(favouriteItems()).toEqual(['/test-shirt.html']);
  expect(sentTo(LINE).map((s) => s.body)).toEqual([{ quantity: 0 }]);
  expect(pageText()).toContain('Saved to your favourites');
});

it('asks a signed-out visitor to sign in before saving a favourite', async () => {
  openBrowser('/cart/', false);
  await open(cartOf({}));
  await press('Move to favourites');
  expect(wentTo()).toEqual(['go /login?target=%2Fcart%2F']);
  expect(favouriteItems()).toEqual([]);
  expect(sentTo(LINE)).toEqual([]);
});
