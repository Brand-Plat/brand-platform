// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it } from 'vitest';
import { addressOf, afternoon, cartOf, morning, orderOf, sessionOf } from '@/components/checkout/testing/checkout-data';
import {
  closeBrowser,
  find,
  holdBack,
  loseConnection,
  openBrowser,
  press,
  replyTo,
  sentTo,
  show,
  wentTo,
} from '@/components/checkout/testing/screen-rig';
import { readAgain } from '@/lib/client/bag';
import { choose, chosen } from '@/lib/client/checkout';
import { useCheckout, useSession } from './use-checkout';

const ADDRESSES = 'GET /api/me/addresses';
const OPEN = 'POST /api/checkout-sessions';
const SIGN_IN = `replace /login?target=${encodeURIComponent('/checkout/confirm/')}`;
const GONE = { status: 422, body: { code: 'CHECKOUT_DELIVERY_UNAVAILABLE', detail: 'That time is taken.' } };

function Bag() {
  const checkout = useCheckout();
  return <output>{checkout ? `${checkout.placed?.orderId ?? 'bag'}: ${checkout.items.length}` : 'unknown'}</output>;
}

function Session() {
  const { addresses, address, session, problem, window: time, pickAddress, pickWindow } = useSession(true);
  return (
    <>
      <output>
        {JSON.stringify({
          known: addresses?.length ?? null,
          address: address?.addressId ?? null,
          session: session?.checkoutSessionId ?? null,
          problem: problem?.message ?? null,
          startsAt: time?.startsAt ?? null,
        })}
      </output>
      <button type="button" onClick={() => pickAddress('b')}>
        Pick b
      </button>
      <button type="button" onClick={() => pickWindow(afternoon)}>
        Pick afternoon
      </button>
    </>
  );
}
const shown = () => find('output').textContent;
const seen = () => JSON.parse(shown()) as Record<string, unknown>;
const opened = (id: string) => ({ status: 201, body: sessionOf(id) });
const haveAddresses = (...items: object[]) => replyTo(ADDRESSES, { status: 200, body: { items } });

async function fillBag(...lines: object[]) {
  replyTo('GET /api/carts/current', { status: 200, body: cartOf(...lines) });
  await readAgain();
}

beforeEach(() => openBrowser('/checkout/confirm/'));
afterEach(closeBrowser);

it('sends a signed-out visitor to sign in, and back', async () => {
  openBrowser('/checkout/confirm/', false);
  await show(<Bag />);
  expect(wentTo()).toEqual([SIGN_IN]);
});

it('is about the bag when no order is named', async () => {
  await fillBag({});
  await show(<Bag />);
  expect(shown()).toBe('bag: 1');
});

it('goes back to the bag when it becomes empty', async () => {
  await fillBag({});
  await show(<Bag />);
  await fillBag();
  expect(wentTo()).toEqual(['replace /cart/']);
});

it('is about an order already placed when the address names one', async () => {
  openBrowser('/checkout/confirm/?order=order-1');
  replyTo('GET /api/orders/order-1', { status: 200, body: orderOf('order-1') });
  await show(<Bag />);
  expect(shown()).toBe('order-1: 1');
});

it.each([
  [404, '/checkout/done/?order=order-1', true],
  [401, `/login?target=${encodeURIComponent('/checkout/confirm/?order=order-1')}`, false],
])('leaves when the order answers %i', async (status, place, stillSignedIn) => {
  openBrowser('/checkout/confirm/?order=order-1');
  replyTo('GET /api/orders/order-1', { status, body: {} });
  await show(<Bag />);
  expect(wentTo()).toEqual([`replace ${place}`]);
  expect(document.cookie.includes('signed-in=1')).toBe(stillSignedIn);
});

it.each([
  ['the one chosen before', { addressId: 'b' }, [addressOf('a', { isDefault: true }), addressOf('b')], 'b'],
  [
    'the default when the one chosen before is gone',
    { addressId: 'z' },
    [addressOf('a'), addressOf('b', { isDefault: true })],
    'b',
  ],
  ['the first when none is the default', {}, [addressOf('a'), addressOf('b')], 'a'],
])('opens the checkout for %s', async (_, before, items, expected) => {
  choose(before);
  haveAddresses(...items);
  replyTo(OPEN, opened('session-1'));
  await show(<Session />);
  expect(sentTo(OPEN)).toEqual([{ route: OPEN, key: expect.any(String), body: { addressId: expected } }]);
  expect(seen()).toEqual({
    known: 2,
    address: expected,
    session: 'session-1',
    problem: null,
    startsAt: morning.startsAt,
  });
  expect(chosen().addressId).toBe(expected);
});

it('opens nothing without an address', async () => {
  haveAddresses();
  await show(<Session />);
  expect(sentTo(OPEN)).toEqual([]);
  expect(seen()).toMatchObject({ known: 0, address: null, session: null, problem: null });
});

it('opens it again, with a key of its own, for another time and another address', async () => {
  haveAddresses(addressOf('a'), addressOf('b'));
  replyTo(OPEN, opened('session-1'), opened('session-2'), opened('session-3'));
  await show(<Session />);
  await press('Pick afternoon');
  await press('Pick b');
  expect(sentTo(OPEN).map((s) => s.body)).toEqual([
    { addressId: 'a' },
    { addressId: 'a', deliveryWindow: afternoon },
    { addressId: 'b', deliveryWindow: afternoon },
  ]);
  expect(new Set(sentTo(OPEN).map((s) => s.key)).size).toBe(3);
  expect(chosen()).toEqual({ addressId: 'b', window: afternoon });
  expect(seen()).toMatchObject({ address: 'b', session: 'session-3', startsAt: afternoon.startsAt });
});

it('falls back to the earliest time when the remembered one is taken', async () => {
  choose({ window: afternoon });
  haveAddresses(addressOf('a'));
  replyTo(OPEN, GONE, opened('session-2'));
  await show(<Session />);
  expect(sentTo(OPEN).map((s) => s.body)).toEqual([{ addressId: 'a', deliveryWindow: afternoon }, { addressId: 'a' }]);
  expect(chosen().window).toBeUndefined();
  expect(seen()).toMatchObject({ session: 'session-2', problem: null, startsAt: morning.startsAt });
});

it('asks once when no time is free at all', async () => {
  haveAddresses(addressOf('a'));
  replyTo(OPEN, GONE);
  await show(<Session />);
  expect(sentTo(OPEN)).toHaveLength(1);
  expect(seen()).toMatchObject({ session: null, problem: 'That time is taken.' });
});

it.each([
  ['answer', 201, sessionOf('session-old')],
  ['refusal', 500, { detail: 'Too late.' }],
  ['end of the session', 401, {}],
])('ignores the late %s of an opening that another one replaced', async (_, status, body) => {
  haveAddresses(addressOf('a'), addressOf('b'));
  const give = holdBack(OPEN);
  await show(<Session />);
  await press('Pick b');
  await give(status, body);
  expect(seen()).toMatchObject({ address: 'b', session: null, problem: null });
  expect(wentTo()).toEqual([]);
});

it('keeps the answer to the latest opening', async () => {
  haveAddresses(addressOf('a'), addressOf('b'));
  const give = holdBack(OPEN);
  await show(<Session />);
  await press('Pick b');
  await give(201, sessionOf('session-old'));
  await give(201, sessionOf('session-new'));
  expect(seen()).toMatchObject({ address: 'b', session: 'session-new', problem: null });
});

it.each([ADDRESSES, OPEN])('goes to sign-in when %s says the session is over', async (route) => {
  haveAddresses(addressOf('a'));
  replyTo(route, { status: 401, body: {} });
  await show(<Session />);
  expect(wentTo()).toEqual([SIGN_IN]);
  expect(document.cookie).not.toContain('signed-in=1');
});

it('says so when the addresses cannot be read', async () => {
  loseConnection(ADDRESSES);
  await show(<Session />);
  expect(seen()).toMatchObject({
    known: 0,
    session: null,
    problem: 'We can’t reach the server. Check your connection and try again.',
  });
});
