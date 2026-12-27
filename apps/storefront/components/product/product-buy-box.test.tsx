// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { control, find, mount, press, type } from '@/components/ui/mount-for-test';
import { card, clearShop, noticesShown, size, stubLocation, stubShop } from '@/components/ui/shop-for-test';
import { readReminder, writeReminder } from '@/lib/client/reminders';
import { markSignedIn } from '@/lib/client/session';
import ProductBuyBox from './product-buy-box';
import type { ProductSize } from './types';

const LIST = 'ul[aria-label="Sizes"]';
const list = () => document.querySelector(LIST);
const opener = () => find('[aria-controls]');

let page: ReturnType<typeof mount>;
const start = (...sizes: ProductSize[]) => {
  stubLocation('/plain-tee.html');
  const bagged = stubShop(card(...sizes));
  page = mount(<ProductBuyBox sizes={sizes} href="/plain-tee.html" />);
  return bagged;
};
afterEach(() => {
  page.leave();
  clearShop();
});

describe('choosing and buying a size', () => {
  it('adds the only size at once', async () => {
    const bagged = start(size('One size'));
    await press(control('Add to bag'));
    await vi.waitFor(() => expect(bagged).toEqual(['sku-One size']));
  });

  it('asks for the size first', async () => {
    const bagged = start(size('S'), size('M'));
    await press(control('Add to bag'));
    expect(document.activeElement).toBe(find(LIST));
    expect(bagged).toEqual([]);
  });

  it('adds the size it asked for', async () => {
    const bagged = start(size('S'), size('M'));
    await press(control('Add to bag'));
    await press(control('M', find(LIST)));
    await vi.waitFor(() => expect(bagged).toEqual(['sku-M']));
    expect(list()).toBeNull();
    expect(document.activeElement).toBe(opener());
  });

  it('only chooses when the list was opened by itself', async () => {
    const bagged = start(size('S'), size('M'));
    await press(opener());
    await press(control('S', find(LIST)));
    expect(opener().textContent).toBe('S');
    expect(bagged).toEqual([]);
  });

  it('marks the size chosen before', async () => {
    start(size('S'), size('M'));
    await press(opener());
    await press(control('S', find(LIST)));
    await press(opener());
    expect(control('S', find(LIST)).getAttribute('aria-pressed')).toBe('true');
  });
});

describe('the list of sizes', () => {
  it('closes on Escape and gives the focus back', async () => {
    start(size('S'), size('M'));
    await press(opener());
    await type('Escape');
    expect(list()).toBeNull();
    expect(document.activeElement).toBe(opener());
  });

  it('sets a reminder for a size that has gone', async () => {
    const bagged = start(size('S', false), size('M'));
    markSignedIn(true);
    await press(opener());
    await press(control('Out of stock. Set a reminder S'));
    expect(readReminder('/plain-tee.html')).toBe('sku-S');
    expect(noticesShown()).toEqual(['Reminder on']);
    expect(list()).toBeNull();
    expect(bagged).toEqual([]);
  });

  it('shows a reminder that is on', async () => {
    writeReminder('/plain-tee.html', 'sku-S');
    start(size('S', false), size('M'));
    await press(opener());
    expect(control('Reminder on (S)').textContent).toBe('Reminder on');
  });
});
