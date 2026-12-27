// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { card, clearShop, noticesShown, size, stubShop } from '@/testing/shop';
import { holdTimeLimits, neverAnswered } from '@/testing/slow-shop';
import { addToBag, readAgain, setQuantity } from './bag';

const TEE = { href: '/plain-tee.html', size: 'M' };
const TOO_LONG = 'That took too long. Check your bag before you try again.';
const isLookup = (url: string) => url.includes('/by-slug/');
const isChange = (_: string, init?: RequestInit) => init?.method === 'PUT';
const isRead = (url: string, init?: RequestInit) => init?.method === 'GET' && url.endsWith('/carts/current');

let bagged: string[];
let time: ReturnType<typeof holdTimeLimits>;
beforeEach(() => {
  bagged = stubShop(card(size('M')));
  time = holdTimeLimits();
});
afterEach(clearShop);

function holdFirst(matches: (url: string, init?: RequestInit) => boolean, held = neverAnswered) {
  const shop = fetch;
  let holding = false;
  vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
    if (holding || !matches(url, init)) return shop(url, init);
    holding = true;
    return held(init);
  });
  return async <T>(work: Promise<T>) => {
    await vi.waitFor(() => expect(holding).toBe(true));
    time.runOut();
    return work;
  };
}
const stopsHalfway = async (init?: RequestInit) =>
  new Response(
    new ReadableStream({
      start: (stream) => init?.signal?.addEventListener('abort', () => stream.error(init.signal?.reason)),
    }),
  );

it.each([
  ['a product that is not looked up', isLookup, () => addToBag(TEE, false), undefined],
  ['an add that is not answered', isChange, () => addToBag(TEE, false), undefined],
  ['an answer that stops halfway', isChange, () => addToBag(TEE, false), stopsHalfway],
  ['a quantity that is not changed', isChange, () => setQuantity('sku-M', 2), undefined],
])('gives up on %s in ten seconds, and says so', async (_, matches, change, held) => {
  const timeOut = holdFirst(matches, held);
  expect(await timeOut(change())).toBe(false);
  expect(noticesShown()).toEqual([TOO_LONG]);
  expect(new Set(time.limits)).toEqual(new Set([10_000]));
});

it('goes on with the next add after one that was too slow', async () => {
  const timeOut = holdFirst(isChange);
  await timeOut(addToBag(TEE, false));
  expect(await addToBag(TEE, false)).toBe(true);
  expect(bagged).toEqual(['sku-M']);
});

it('gives up on the first read of the bag, which an add needs', async () => {
  vi.resetModules();
  const fresh = await import('./bag');
  const timeOut = holdFirst(isRead);
  expect(await timeOut(fresh.addToBag(TEE, false))).toBe(false);
  expect(noticesShown()).toEqual([TOO_LONG]);
});

it('gives up on reading the bag too', async () => {
  const timeOut = holdFirst(isRead);
  await timeOut(readAgain());
  expect(time.limits).toEqual([10_000]);
});
