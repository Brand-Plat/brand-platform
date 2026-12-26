// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CardSizes } from '@/app/api/card-sizes/route';
import { control, find, mount, press, type } from '@/components/ui/mount-for-test';
import { card, clearShop, noticesShown, size, stubLocation, stubShop } from '@/components/ui/shop-for-test';
import { readReminder } from '@/lib/client/reminders';
import { markSignedIn } from '@/lib/client/session';
import BoardActions from './board-actions';
import type { BoardCard } from './board-items';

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

const Board = () => (
  <main>
    <button type="button" aria-label="Back icon" />
    <div data-testid="header-top-action-bar">
      <button type="button" aria-label="Share board button" />
      <button type="button" aria-label="Board menu" data-testid="open-menu-button-web" aria-expanded="false" />
      <button type="button" aria-label="Follow board" />
    </div>
    <section aria-label="Selected item details" id="board-item-two">
      <button type="button" aria-label="Item menu" data-testid="open-menu-button-web" aria-expanded="false" />
    </section>
    <button type="button" aria-label="Add to bag" data-board-item="one" />
    <button type="button" aria-label="More options" data-board-item="one" aria-expanded="false" />
    <button type="button" aria-label="Something else" />
    <BoardActions items={items} />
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

  it('give way to a report', async () => {
    start();
    await press(control('Board menu'));
    await press(control('Report a problem'));
    expect(menuTitle()).toBeUndefined();
    expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1);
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

  it('opens the product when its sizes can’t be had', async () => {
    start(null);
    await press(control('Add to bag'));
    await vi.waitFor(() => expect(place.href).toBe('/one.html'));
  });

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
