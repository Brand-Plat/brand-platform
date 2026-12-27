// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { click, find, focus, mount, point, pressKeyOn } from '@/testing/page';
import CategoryNavigation from './category-navigation';
import type { Category } from './menu-types';

const category = (name: string): Category => ({
  name,
  href: `/${name}/`,
  columns: [{ title: `All ${name}`, links: [{ name: `New ${name}`, href: `/new-${name}/` }] }],
  promos: [],
});
const menu = () => find('#category-menu');
const button = (name: string) => find(`button[aria-label="${name}, Menu"]`);
const link = (name: string) => find(`nav a[href="/${name}/"]`);
const isOpen = () => menu().hasAttribute('data-open');

let page: ReturnType<typeof mount>;
beforeEach(() => {
  page = mount(<CategoryNavigation categories={[category('shoes'), category('coats')]} />);
});
afterEach(() => page.leave());

const tap = () => {
  const event = new Event('touchend', { bubbles: true, cancelable: true });
  act(() => void link('shoes').dispatchEvent(event));
  return event.defaultPrevented;
};
const endOpening = () => act(() => void menu().dispatchEvent(new Event('transitionend', { bubbles: true })));

describe('the category menu under a mouse or a finger', () => {
  beforeEach(() => point(link('shoes'), 'pointerover'));

  it('opens on the category under the mouse', () => {
    expect([isOpen(), menu().getAttribute('aria-label')]).toEqual([true, 'shoes']);
  });

  it('follows the mouse to the next category', () => {
    point(link('shoes'), 'pointerout', { relatedTarget: link('coats') });
    expect([isOpen(), menu().getAttribute('aria-label')]).toEqual([true, 'coats']);
  });

  it('closes when the mouse leaves, and keeps its links while it slides away', () => {
    point(link('shoes'), 'pointerout', { relatedTarget: document.body });
    expect(isOpen()).toBe(false);
    expect(menu().textContent).toContain('New shoes');
  });

  it('lets a tap follow the link while its menu is open', () => {
    expect(tap()).toBe(false);
  });
});

it('opens the category menu on a first tap instead of following the link', () => {
  expect(tap()).toBe(true);
  expect(isOpen()).toBe(true);
});

describe('the category menu from its button', () => {
  beforeEach(() => click(button('shoes')));

  it('opens', () => {
    expect([isOpen(), button('shoes').getAttribute('aria-expanded')]).toEqual([true, 'true']);
  });

  it('closes again on a second press', () => {
    click(button('shoes'));
    expect(isOpen()).toBe(false);
  });

  it('takes the focus in with the down arrow', () => {
    const event = pressKeyOn(button('shoes'), 'ArrowDown');
    expect(event.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(find('#category-menu a'));
  });

  it('leaves the down arrow alone on the button of another category', () => {
    expect(pressKeyOn(button('coats'), 'ArrowDown').defaultPrevented).toBe(false);
  });

  it('closes on Escape and gives the focus back to the button', () => {
    focus(find('#category-menu a'));
    pressKeyOn(find('#category-menu a'), 'Escape');
    expect(isOpen()).toBe(false);
    expect(document.activeElement).toBe(button('shoes'));
  });
});

describe('the open category menu', () => {
  beforeEach(() => {
    page.host.appendChild(document.createElement('button')).id = 'elsewhere';
    focus(button('shoes'));
    click(button('shoes'));
  });

  it.each([
    { what: 'a press inside', doIt: () => point(menu(), 'pointerdown'), open: true },
    { what: 'a press outside', doIt: () => point(document.body, 'pointerdown'), open: false },
    { what: 'the focus moving inside', doIt: () => focus(find('#category-menu a')), open: true },
    { what: 'the focus moving outside', doIt: () => focus(find('#elsewhere')), open: false },
  ])('after $what is open: $open', ({ doIt, open }) => {
    doIt();
    expect(isOpen()).toBe(open);
  });

  it('is not settled while it still opens', () => {
    expect(menu().hasAttribute('data-settled')).toBe(false);
  });

  it('is settled once its opening has ended', () => {
    endOpening();
    expect(menu().hasAttribute('data-settled')).toBe(true);
  });

  it('is not settled when it opens again', () => {
    endOpening();
    click(button('shoes'));
    click(button('shoes'));
    expect([isOpen(), menu().hasAttribute('data-settled')]).toEqual([true, false]);
  });
});
