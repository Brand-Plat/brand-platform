// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addToBag, readAgain } from '@/lib/client/bag';
import { click, find, mount, point, pressKeyOn, wait } from '@/testing/page';
import MiniCart from './mini-cart';

const birr = (amountMinor: number) => ({ amountMinor, currency: 'ETB' });
const line = (offerId: string, quantity: number) => ({
  offerId,
  slug: `thing-${offerId}`,
  brand: 'Test label',
  title: `Thing ${offerId}`,
  image: null,
  colour: 'Blue',
  sizeLabel: 'M',
  unitPrice: birr(10_000),
  compareAt: null,
  quantity,
  maxQuantity: 5,
  lineTotal: birr(10_000 * quantity),
});

function serveBag(lines: Map<string, number>) {
  const cart = () => {
    const all = [...lines].map(([id, quantity]) => line(id, quantity));
    const sum = birr(all.reduce((total, each) => total + each.lineTotal.amountMinor, 0));
    return {
      lines: all,
      giftCardLines: [],
      itemCount: all.reduce((count, each) => count + each.quantity, 0),
      promo: null,
      freeDeliveryFrom: birr(50_000),
      totals: { itemsGross: sum, discount: birr(0), delivery: birr(5_000), giftCard: birr(0), total: sum },
    };
  };
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (init?.method === 'GET' && !url.includes('/carts/'))
      return Response.json({ offers: [{ offerId: 'c', sizeLabel: 'M' }] });
    if (init?.body) {
      const id = url.split('/').at(-1)!;
      const { quantity } = JSON.parse(String(init.body)) as { quantity: number };
      if (quantity) lines.set(id, quantity);
      else lines.delete(id);
    }
    return Response.json(cart());
  });
}

const link = () => find('[data-testid="cart-link"]');
const panel = () => document.querySelector('#mini-bag');
const rows = () => [...document.querySelectorAll<HTMLElement>('.mini-bag__items > li')];
const isGone = (row: HTMLElement) => row.lastElementChild!.hasAttribute('data-folded');
const hover = () => point(link(), 'pointerover');
const leave = () => point(link(), 'pointerout', { relatedTarget: document.body });

let page: ReturnType<typeof mount>;
beforeEach(async () => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  serveBag(
    new Map([
      ['a', 1],
      ['b', 2],
      ['c', 1],
    ]),
  );
  page = mount(<MiniCart />);
  await act(readAgain);
});
afterEach(() => {
  page.leave();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const remove = async (at: number) => {
  click(rows()[at]!.querySelector<HTMLElement>('[aria-label="Remove item"]')!);
  await wait(0);
};
const isExpanded = () => link().getAttribute('aria-expanded') === 'true';

describe('what is in the header’s bag', () => {
  it('counts what is in the bag', () => {
    expect(link().getAttribute('aria-label')).toBe('Your bag, 4 Items');
  });

  it('lists it and says how far free delivery is', () => {
    hover();
    expect(rows()).toHaveLength(3);
    expect(find('.mini-bag__head').textContent).toContain('4 items');
    expect(find('.mini-bag__goal').textContent).toContain('more and delivery is free');
  });

  it('keeps a removed row in its place, with the focus on Undo', async () => {
    hover();
    await remove(1);
    expect(rows().map(isGone)).toEqual([false, true, false]);
    expect(document.activeElement?.textContent?.trim()).toBe('Undo');
  });

  it('puts a removed row back with Undo', async () => {
    hover();
    await remove(1);
    click(document.activeElement as HTMLElement);
    await wait(0);
    expect(rows().map(isGone)).toEqual([false, false, false]);
  });

  it('drops a removed row at the next opening', async () => {
    hover();
    await remove(0);
    leave();
    await wait(300);
    await wait(200);
    hover();
    expect(rows().map(isGone)).toEqual([false, false]);
  });
});

describe('the panel of the header’s bag', () => {
  it.each([
    { ms: 3999, open: true },
    { ms: 4000, open: false },
  ])('$ms ms after something is added is open: $open', async ({ ms, open }) => {
    await act(() => addToBag({ href: '/thing-c.html', size: 'M' }));
    await wait(ms);
    expect(isExpanded()).toBe(open);
  });

  it.each([
    { ms: 299, open: true },
    { ms: 300, open: false },
  ])('$ms ms after the mouse left is open: $open', async ({ ms, open }) => {
    hover();
    leave();
    await wait(ms);
    expect(isExpanded()).toBe(open);
  });

  it('leaves the page once it has closed', async () => {
    hover();
    leave();
    await wait(300);
    await wait(200);
    expect(panel()).toBeNull();
  });

  it('takes the focus in with the down arrow', () => {
    pressKeyOn(link(), 'ArrowDown');
    expect(isExpanded()).toBe(true);
    expect(document.activeElement).toBe(find('#mini-bag'));
  });

  it('closes on Escape and gives the focus back to the bag', () => {
    pressKeyOn(link(), 'ArrowDown');
    pressKeyOn(find('#mini-bag'), 'Escape');
    expect(isExpanded()).toBe(false);
    expect(document.activeElement).toBe(link());
  });
});
