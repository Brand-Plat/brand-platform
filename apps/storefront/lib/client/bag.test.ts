// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { card, clearShop, noticesShown, size, stubShop } from '@/components/ui/shop-for-test';
import { addToBag } from './bag';
import { holdTimeLimits, neverAnswered } from './slow-shop.testing';

const TEE = { href: '/plain-tee.html', size: 'M' };

let bagged: string[];
let asked: number;
let time: ReturnType<typeof holdTimeLimits>;
let put: (init?: RequestInit) => Promise<Response>;
beforeEach(() => {
  bagged = stubShop(card(size('M')));
  const shop = fetch;
  asked = 0;
  put = neverAnswered;
  time = holdTimeLimits();
  vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
    if (init?.method === 'PUT') asked += 1;
    return init?.method === 'PUT' && asked === 1 ? put(init) : shop(url, init);
  });
});
afterEach(clearShop);

const addTooSlowly = async () => {
  const added = addToBag(TEE, false);
  await vi.waitFor(() => expect(asked).toBe(1));
  time.runOut();
  return added;
};

it('gives up on an add that is not answered in ten seconds, and says so', async () => {
  expect(await addTooSlowly()).toBe(false);
  expect(noticesShown()).toEqual(['That took too long. Check your bag before you try again.']);
  expect(new Set(time.limits)).toEqual(new Set([10_000]));
});

it('gives up on an answer that stops halfway', async () => {
  put = async (init) =>
    new Response(
      new ReadableStream({
        start: (stream) => init?.signal?.addEventListener('abort', () => stream.error(init.signal?.reason)),
      }),
    );
  expect(await addTooSlowly()).toBe(false);
  expect(noticesShown()).toEqual(['That took too long. Check your bag before you try again.']);
});

it('goes on with the next add after one that was too slow', async () => {
  await addTooSlowly();
  expect(await addToBag(TEE, false)).toBe(true);
  expect(bagged).toEqual(['sku-M']);
});
