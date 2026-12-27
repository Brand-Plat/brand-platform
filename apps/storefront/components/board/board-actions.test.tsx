// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CardSizes } from '@/app/api/card-sizes/route';
import { control, find, mount, press, type } from '@/components/ui/mount-for-test';
import { card, clearShop, noticesShown, size, stubLocation, stubShop } from '@/components/ui/shop-for-test';
import { unreachable } from '@/lib/client/card-sizes';
import { readReminder } from '@/lib/client/reminders';
import { markSignedIn } from '@/lib/client/session';
import BoardActions from './board-actions';
import type { BoardCard } from './board-items';
import { Opener } from './opener';

const item = (key: string): BoardCard => ({
  key,
  sku: `sku-${key}`,
  href: `/${key}.html`,
  brand: 'Alpha',
  name: `Item ${key}`,
  image: null,
  flags: [],
  price: [],
  video: false,
  sale: false,
  category: 'SHOES',
});
const items = [item('one'), item('two')];

const Board = ({ selected = 'two' }: { selected?: string }) => (
  <main>
    <button type="button" aria-label="Back icon" />
    <div data-testid="header-top-action-bar">
      <button type="button" aria-label="Share board button" />
      <Opener opens="board-menu" aria-label="Board menu" />
      <button type="button" aria-label="Follow board" />
    </div>
    <Opener opens="item-menu" item={selected} aria-label="Item menu" />
    <Opener opens="item-menu" item="gone" aria-label="Lost menu" />
    <button type="button" aria-label="Add to bag" data-board-item="one" />
    <div data-second="">
      <button type="button" aria-label="Add to bag" data-board-item="two" />
    </div>
    <Opener opens="item-options" item="one" aria-label="More options" />
    <button type="button" aria-label="Something else" />
    <BoardActions items={items} selected={selected} />
  </main>
);

const menuTitle = () => document.querySelector('[data-board-popover] h2')?.textContent;
const expanded = (name: string) => control(name).getAttribute('aria-expanded');
const over = (el: Element, pointerType = 'mouse') =>
  act(async () => el.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType })));

let page: ReturnType<typeof mount>;
let place: ReturnType<typeof stubLocation>;
let bagged: string[];
const start = (sizes: CardSizes | null = null) => {
  place = stubLocation('/boards/b1');
  bagged = stubShop(sizes);
  page = mount(<Board />);
};
afterEach(() => {
  page.leave();
  clearShop();
});

describe('the menus of a board', () => {
  it('open for the board', async () => {
    start();
    await press(control('Board menu'));
    expect(menuTitle()).toBe('Board options');
    expect(expanded('Board menu')).toBe('true');
  });

  it('close on Escape', async () => {
    start();
    await press(control('Board menu'));
    await type('Escape');
    expect(menuTitle()).toBeUndefined();
    expect(expanded('Board menu')).toBe('false');
  });

  it('lead on from the item they stand in', async () => {
    start();
    await press(control('Item menu'));
    await press(control('Similar items'));
    expect(place.href).toBe('/reco-catalog/sku-two/');
  });

  it('stay shut for an item that is not on the board', async () => {
    start();
    await press(control('Lost menu'));
    expect(menuTitle()).toBeUndefined();
    expect(expanded('Lost menu')).toBe('false');
  });

  it('close at a touch elsewhere', async () => {
    start();
    await press(control('Board menu'));
    const touch = new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' });
    await act(async () => control('Something else').dispatchEvent(touch));
    expect(menuTitle()).toBeUndefined();
  });

  it('give way to a report', async () => {
    start();
    await press(control('Board menu'));
    await press(control('Report a problem'));
    expect(menuTitle()).toBeUndefined();
    expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1);
  });
});

describe('the focus in the menus of a board', () => {
  const popover = () => find('[role="dialog"][aria-label="Board options"]');

  it('moves into a menu that was pressed open', async () => {
    start();
    await press(control('Board menu'));
    expect(document.activeElement).toBe(popover());
  });

  it('stays where it is when the mouse opens one', async () => {
    start();
    control('Something else').focus();
    await over(control('Board menu'));
    expect(document.activeElement).toBe(control('Something else'));
    await type('Escape');
    expect(document.activeElement).toBe(control('Something else'));
  });

  it('moves into a menu the mouse had opened once it is pressed', async () => {
    start();
    await over(control('Board menu'));
    await press(control('Board menu'));
    expect(document.activeElement).toBe(popover());
  });

  it('moves into the next menu that is pressed open', async () => {
    start();
    await press(control('Board menu'));
    await press(control('Item menu'));
    expect(document.activeElement).toBe(find('[role="dialog"][aria-label="More options"]'));
  });

  it('goes back to the button on Escape', async () => {
    start();
    await press(control('Board menu'));
    await type('Escape');
    expect(document.activeElement).toBe(control('Board menu'));
  });

  it.each([
    ['Tab past the last row', 'Report a problem', false],
    ['Shift and Tab before the first', 'Follow', true],
  ])('goes back to the button with %s', async (_, row, shiftKey) => {
    start();
    await press(control('Board menu'));
    control(row, popover()).focus();
    await type('Tab', { shiftKey });
    expect(menuTitle()).toBeUndefined();
    expect(document.activeElement).toBe(control('Board menu'));
  });

  it('is left to the browser between the rows', async () => {
    start();
    await press(control('Board menu'));
    control('Share', popover()).focus();
    expect((await type('Tab')).defaultPrevented).toBe(false);
    expect(menuTitle()).toBe('Board options');
  });
});

describe('the menus of a board as its page changes', () => {
  const changeItem = async () => {
    start();
    await over(control('Item menu'));
    page.show(<Board selected="one" />);
  };

  it('close when another item takes the place of theirs', async () => {
    await changeItem();
    expect(menuTitle()).toBeUndefined();
    expect(expanded('Item menu')).toBe('false');
  });

  it('open for the item that took the place', async () => {
    await changeItem();
    await over(control('Item menu'));
    await press(control('Similar items'));
    expect(place.href).toBe('/reco-catalog/sku-one/');
  });

  it('leave no button open behind them', async () => {
    start();
    await press(control('Board menu'));
    page.leave();
    page = mount(<Opener opens="board-menu" aria-label="Board menu" />);
    expect(expanded('Board menu')).toBe('false');
  });
});

describe('the menus of a board under a mouse', () => {
  it('open', async () => {
    start();
    await over(control('Board menu'));
    expect(menuTitle()).toBe('Board options');
  });

  it('stay shut under a finger', async () => {
    start();
    await over(control('Board menu'), 'touch');
    expect(menuTitle()).toBeUndefined();
  });

  it('stay while the mouse is on them', async () => {
    start();
    await over(control('Board menu'));
    await over(find('[data-board-popover]'));
    expect(menuTitle()).toBe('Board options');
  });

  it('change with the button', async () => {
    start();
    await over(control('Board menu'));
    await over(control('Item menu'));
    expect(menuTitle()).toBe('More options');
    expect([expanded('Board menu'), expanded('Item menu')]).toEqual(['false', 'true']);
  });

  it('close when it goes elsewhere', async () => {
    start();
    await over(control('Board menu'));
    await over(control('Something else'));
    expect(menuTitle()).toBeUndefined();
  });
});

describe('the other buttons of a board', () => {
  it('share the address without its query', async () => {
    start();
    place.href = 'https://shop.test/boards/b1?item=one';
    await press(control('Share board button'));
    expect(await navigator.clipboard.readText()).toBe('https://shop.test/boards/b1');
    expect(noticesShown()).toEqual(['Link copied, ready to share']);
  });

  it('ask a guest to sign in before following', async () => {
    start();
    await press(control('Follow board'));
    expect(place.href).toContain('target=%2Fboards%2Fb1');
  });

  it('open an item’s options', async () => {
    start();
    await press(control('More options'));
    expect(find('[role="dialog"] h2').textContent).toBe('Alpha');
    expect(expanded('More options')).toBe('true');
  });

  it('take the focus back from an item’s options', async () => {
    start();
    await press(control('More options'));
    await type('Escape');
    expect(expanded('More options')).toBe('false');
    expect(document.activeElement).toBe(control('More options'));
  });

  it.each([
    ['Something else', false],
    ['Follow board', true],
  ])('%s: the click is taken over: %s', (name, taken) => {
    start();
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    act(() => void control(name).dispatchEvent(click));
    expect(click.defaultPrevented).toBe(taken);
  });
});

describe('the bag button of a board’s item', () => {
  it('adds an item’s only size at once', async () => {
    start(card(size('One size')));
    await press(control('Add to bag'));
    await vi.waitFor(() => expect(noticesShown()).toEqual(['In your bag']));
    expect(bagged).toEqual(['sku-One size']);
  });

  it('asks which size, and adds the one picked', async () => {
    start(card(size('S'), size('M')));
    await press(control('Add to bag'));
    const sizes = await vi.waitFor(() => find('[aria-label="More options Item one - Blue"]'));
    await press(control('M', sizes));
    await vi.waitFor(() => expect(bagged).toEqual(['sku-M']));
  });

  it.each([
    ['can’t be had', null],
    ['are none', card()],
  ])('opens the product when its sizes %s', async (_, sizes) => {
    start(sizes);
    await press(control('Add to bag'));
    await vi.waitFor(() => expect(place.href).toBe('/one.html'));
  });

  it('says so, and stays, when the sizes can’t be reached', async () => {
    start();
    const before = place.href;
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
    await press(control('Add to bag'));
    await vi.waitFor(() => expect(noticesShown()).toEqual([unreachable('Item one')]));
    expect(place.href).toBe(before);
  });

  it('adds one when pressed twice in a row', async () => {
    start(card(size('One size')));
    await act(async () => {
      control('Add to bag').click();
      control('Add to bag').click();
    });
    await vi.waitFor(() => expect(noticesShown()).toEqual(['In your bag']));
    expect(bagged).toEqual(['sku-One size']);
  });

  it('asks about the item pressed last, whichever answer comes first', async () => {
    start();
    const answers = new Map<string, (sizes: CardSizes) => void>();
    vi.stubGlobal('fetch', (url: string) => {
      const asked = new URL(url, 'http://shop.test').searchParams.get('p') ?? '';
      return new Promise<Response>((resolve) => {
        answers.set(asked, (sizes) => resolve(new Response(JSON.stringify(sizes))));
      });
    });
    await press(control('Add to bag'));
    await press(control('Add to bag', find('[data-second]')));
    await act(async () => answers.get('/two.html')?.(card(size('S'), size('M'))));
    await act(async () => answers.get('/one.html')?.(card(size('S'), size('M'))));
    expect(document.querySelector('[aria-label="More options Item two - Blue"]')).not.toBeNull();
    expect(document.querySelector('[aria-label="More options Item one - Blue"]')).toBeNull();
  });
});

describe('the bag buttons of several items', () => {
  const second = () => control('Add to bag', find('[data-second]'));

  it('say which item’s sizes failed, though another was pressed since', async () => {
    start(card(size('One size')));
    const shop = fetch;
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) =>
      url.includes('one.html') ? Promise.reject(new TypeError('Failed to fetch')) : shop(url, init),
    );
    await act(async () => {
      control('Add to bag').click();
      second().click();
    });
    await vi.waitFor(() => expect(noticesShown()).toHaveLength(2));
    expect(noticesShown()).toEqual(expect.arrayContaining([unreachable('Item one'), 'In your bag']));
  });

  it('add an item again once it was added', async () => {
    start(card(size('One size')));
    await press(control('Add to bag'));
    await vi.waitFor(() => expect(bagged).toHaveLength(1));
    await vi.waitFor(() => expect(noticesShown()).toEqual(['In your bag']));
    await press(control('Add to bag'));
    await vi.waitFor(() => expect(bagged).toHaveLength(2));
  });

  it('close a menu when they ask for a size', async () => {
    start(card(size('S'), size('M')));
    await act(async () => {
      control('Add to bag').click();
      control('Board menu').dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
    });
    await vi.waitFor(() => find('[aria-label="More options Item one - Blue"]'));
    expect(menuTitle()).toBeUndefined();
  });
});

describe('a reminder for a board’s item', () => {
  it('sends a guest who wants a reminder to sign in', async () => {
    start(card(size('S', false)));
    await press(control('Add to bag'));
    await press(await vi.waitFor(() => control('SSet a reminder')));
    expect(place.href).toContain('target=%2Fboards%2Fb1');
    expect(readReminder('/plain-tee.html')).toBeNull();
  });

  it('keeps a reminder for a customer', async () => {
    start(card(size('S', false)));
    markSignedIn(true);
    await press(control('Add to bag'));
    await press(await vi.waitFor(() => control('SSet a reminder')));
    expect(readReminder('/plain-tee.html')).toBe('sku-S');
    expect(noticesShown()).toEqual(['Reminder on']);
  });
});
