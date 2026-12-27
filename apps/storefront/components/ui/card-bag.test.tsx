// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CardSizes } from '@/app/api/card-sizes/route';
import { unreachable } from '@/lib/client/card-sizes';
import { readReminder, writeReminder } from '@/lib/client/reminders';
import { markSignedIn } from '@/lib/client/session';
import CardBag from './card-bag';
import { control, find, mount, press } from './mount-for-test';
import { card, clearShop, noticesShown, size, stubLocation, stubShop } from './shop-for-test';

const product = {
  sku: 'p1',
  href: '/plain-tee.html',
  brand: 'Alpha',
  name: 'Tee',
  image: { alt: '', small: '/tee.png' },
  flags: [],
  price: [],
  benefit: null,
};
const SHEET = '#choose-size';

let page: ReturnType<typeof mount>;
const start = (sizes: CardSizes | null) => {
  const place = stubLocation('/women/');
  const bagged = stubShop(sizes);
  page = mount(<CardBag product={product} />);
  return { place, bagged, pressBag: () => press(control('Add Alpha Tee to bag')) };
};
afterEach(() => {
  page.leave();
  clearShop();
});

describe('the bag button on a product card', () => {
  it('adds the only size without asking', async () => {
    const { bagged, pressBag } = start(card(size('One size')));
    await pressBag();
    await vi.waitFor(() => expect(noticesShown()).toEqual(['In your bag']));
    expect(bagged).toEqual(['sku-One size']);
    expect(document.querySelector(SHEET)).toBeNull();
  });

  it('asks which size when there are several', async () => {
    const { bagged, pressBag } = start(card(size('S'), size('M')));
    await pressBag();
    const sheet = await vi.waitFor(() => find(SHEET));
    expect([...sheet.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['S', 'M']);
    expect(bagged).toEqual([]);
  });

  it('adds the size picked', async () => {
    const { bagged, pressBag } = start(card(size('S'), size('M')));
    await pressBag();
    await press(await vi.waitFor(() => control('M', find(SHEET))));
    await vi.waitFor(() => expect(bagged).toEqual(['sku-M']));
  });

  it('opens the product when its sizes can’t be had', async () => {
    const { place, pressBag } = start(null);
    await pressBag();
    await vi.waitFor(() => expect(place.href).toBe('/plain-tee.html'));
  });
});

it('adds one when pressed twice in a row', async () => {
  const { bagged } = start(card(size('One size')));
  await act(async () => {
    control('Add Alpha Tee to bag').click();
    control('Add Alpha Tee to bag').click();
  });
  await vi.waitFor(() => expect(noticesShown()).toEqual(['In your bag']));
  expect(bagged).toEqual(['sku-One size']);
});

it('is busy while it looks the sizes up', async () => {
  const { pressBag } = start(null);
  vi.stubGlobal('fetch', () => new Promise(() => {}));
  await pressBag();
  expect(control('Add Alpha Tee to bag').getAttribute('aria-busy')).toBe('true');
});

it('stays on the page when the sizes can’t be reached', async () => {
  const { place, pressBag } = start(null);
  const before = place.href;
  vi.stubGlobal('fetch', async () => new Response(null, { status: 503 }));
  await pressBag();
  await vi.waitFor(() => expect(noticesShown()).toEqual([unreachable('Tee')]));
  expect(place.href).toBe(before);
});

describe('reminders from a product card', () => {
  it('send a guest to sign in', async () => {
    const { place, bagged, pressBag } = start(card(size('S', false)));
    await pressBag();
    await press(await vi.waitFor(() => control('SSet a reminder')));
    expect(place.href).toContain('target=%2Fwomen%2F');
    expect(readReminder('/plain-tee.html')).toBeNull();
    expect(bagged).toEqual([]);
  });

  it('turn on for a customer', async () => {
    const { pressBag } = start(card(size('S', false)));
    markSignedIn(true);
    await pressBag();
    await press(await vi.waitFor(() => control('SSet a reminder')));
    expect(readReminder('/plain-tee.html')).toBe('sku-S');
    expect(noticesShown()).toEqual(['Reminder on']);
  });

  it('turn off again', async () => {
    writeReminder('/plain-tee.html', 'sku-S');
    const { pressBag } = start(card(size('S', false)));
    markSignedIn(true);
    await pressBag();
    await press(await vi.waitFor(() => control('SReminder on')));
    expect(readReminder('/plain-tee.html')).toBeNull();
    expect(noticesShown()).toEqual(['Reminder off']);
  });
});
