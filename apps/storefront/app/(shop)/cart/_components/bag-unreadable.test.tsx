// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it } from 'vitest';
import { cartOf } from '@/components/checkout/testing/checkout-data';
import {
  closeBrowser,
  find,
  openBrowser,
  pageText,
  press,
  replyTo,
  show,
} from '@/components/checkout/testing/screen-rig';
import Bag from './bag';

beforeEach(() => openBrowser('/cart/'));
afterEach(closeBrowser);

it('says so when the bag cannot be read, and reads it again when asked', async () => {
  await show(<Bag wall={[]} home="/women-home" />);
  const said = pageText();
  replyTo('GET /api/carts/current', { status: 200, body: cartOf({}) });
  await press('Try again');
  expect(said).toContain('We can’t reach your bag');
  expect(find('h1').textContent).toBe('Your bag (1 item)');
});
