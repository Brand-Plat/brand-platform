// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { click, find, focus, mount, point, press, type, wait } from '@/components/site/mount.testing';
import HeroSearch from './hero-search';

const field = () => find<HTMLInputElement>('input');
const options = () => [...document.querySelectorAll<HTMLElement>('[role="option"]')];
const typeHere = (words: string) => type(field(), words);

let page: ReturnType<typeof mount>;
let asked: string[];
let went: string[];
beforeEach(() => {
  vi.useFakeTimers();
  asked = [];
  went = [];
  vi.stubGlobal('fetch', async (url: string) => {
    asked.push(url);
    return Response.json(['red coat', 'red shoes']);
  });
  vi.spyOn(window.location, 'assign').mockImplementation((url) => void went.push(String(url)));
  page = mount(<HeroSearch action="/women/" shop="women" main />);
});
afterEach(() => {
  page.unmount();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
const typeRed = async () => {
  focus(field());
  typeHere('red');
  await wait(120);
};

const send = () => act(() => void find('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));

describe('the header search, asking for suggestions', () => {
  it('waits for a short pause in the typing', async () => {
    focus(field());
    typeHere('re');
    await wait(100);
    typeHere('red ');
    await wait(119);
    expect(asked).toEqual([]);
  });

  it('asks once after the pause, for the last words typed, and lists the answer', async () => {
    focus(field());
    typeHere('re');
    await wait(100);
    typeHere('red ');
    await wait(120);
    expect(asked).toEqual(['/api/search-suggestions?shop=women&q=red']);
    expect(options().map((option) => option.textContent)).toEqual(['red coat', 'red shoes']);
  });

  it('forgets the suggestions when the field is emptied', async () => {
    await typeRed();
    typeHere('');
    expect(options()).toHaveLength(0);
  });

  it('asks nothing once it is gone', async () => {
    typeHere('blue');
    page.unmount();
    await wait(500);
    expect(asked).toEqual([]);
  });
});

describe('the header search, its list', () => {
  it.each([
    { keys: ['ArrowDown'], value: 'red coat', option: 'header-search-dropdown-0' },
    { keys: ['ArrowDown', 'ArrowDown'], value: 'red shoes', option: 'header-search-dropdown-1' },
    { keys: ['ArrowDown', 'ArrowDown', 'ArrowDown'], value: 'red', option: null },
    { keys: ['ArrowUp'], value: 'red shoes', option: 'header-search-dropdown-1' },
  ])('after $keys the field says "$value"', async ({ keys, value, option }) => {
    await typeRed();
    const events = keys.map((key) => press(field(), key));
    expect([field().value, field().getAttribute('aria-activedescendant')]).toEqual([value, option]);
    expect(events.every((event) => event.defaultPrevented)).toBe(true);
  });

  it.each([
    { how: 'Escape', doIt: () => void press(field(), 'Escape'), left: 0 },
    { how: 'a press outside', doIt: () => point(document.body, 'pointerdown'), left: 0 },
    { how: 'a press inside', doIt: () => point(find('form button'), 'pointerdown'), left: 2 },
  ])('after $how it shows $left suggestions', async ({ doIt, left }) => {
    await typeRed();
    doIt();
    expect(options()).toHaveLength(left);
  });
});

describe('the header search, sending', () => {
  it('only focuses the field when there are no words in it', () => {
    send();
    expect(document.activeElement).toBe(field());
    expect(went).toEqual([]);
  });

  it('searches for the words in the field', async () => {
    await typeRed();
    send();
    expect(went).toEqual(['/women/?q=red']);
  });

  it('searches for a chosen suggestion', async () => {
    await typeRed();
    click(options()[1]!);
    expect(went).toEqual(['/women/?q=red%20shoes']);
  });
});
