// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { click, find, mount, pressKeyOn } from '@/testing/page';
import SelectMenus from './select-menus';

const menu = () => document.querySelector<HTMLElement>('.select-menu');
const options = () => [...(menu()?.children ?? [])] as HTMLElement[];
const active = () => options().findIndex((option) => option.hasAttribute('data-active'));
const down = (target: Element, button = 0) => {
  const event = new MouseEvent('mousedown', { bubbles: true, cancelable: true, button });
  target.dispatchEvent(event);
  return event;
};

let page: ReturnType<typeof mount>;
let select: HTMLSelectElement;
let told: string[];
beforeEach(() => {
  page = mount(
    <>
      <SelectMenus />
      <select aria-label="Size" defaultValue="m">
        <option value="s">Small</option>
        <option value="m">Medium</option>
        <option value="l" disabled>
          Large
        </option>
        <option value="x">Extra large</option>
      </select>
      <select id="off" disabled />
      <select id="many" multiple />
      <button type="button">Elsewhere</button>
    </>,
  );
  for (const field of document.querySelectorAll('select')) Object.defineProperty(field, 'size', { value: 0 });
  select = find<HTMLSelectElement>('select');
  told = [];
  for (const type of ['input', 'change']) select.addEventListener(type, () => told.push(`${type} ${select.value}`));
});
afterEach(() => page.leave());

describe('the menu of a select field, opening and moving', () => {
  it('opens in place of the browser’s own, on the chosen option, with the focus', () => {
    expect(down(select).defaultPrevented).toBe(true);
    expect(options().map((option) => option.textContent)).toEqual(['Small', 'Medium', 'Large', 'Extra large']);
    expect(options().map((option) => option.getAttribute('aria-selected'))).toEqual([
      'false',
      'true',
      'false',
      'false',
    ]);
    expect(options().map((option) => !!option.querySelector('svg'))).toEqual([false, true, false, false]);
    expect(options()[2]!.getAttribute('aria-disabled')).toBe('true');
    expect(active()).toBe(1);
    expect(menu()!.getAttribute('aria-label')).toBe('Size');
    expect(menu()!.getAttribute('aria-activedescendant')).toBe('select-menu-option-1');
    expect(document.activeElement).toBe(menu());
    expect(select.getAttribute('aria-expanded')).toBe('true');
  });

  it.each([
    { key: 'ArrowDown', from: 'm', to: 2 },
    { key: 'ArrowUp', from: 's', to: 0 },
    { key: 'ArrowDown', from: 'x', to: 3 },
    { key: 'Home', from: 'x', to: 0 },
    { key: 'End', from: 's', to: 3 },
  ])('$key from $from goes to option $to', ({ key, from, to }) => {
    select.value = from;
    down(select);
    expect(pressKeyOn(menu()!, key).defaultPrevented).toBe(true);
    expect(active()).toBe(to);
  });
});

describe('the menu of a select field, choosing', () => {
  it.each(['Enter', ' '])('chooses with "%s", tells the page once and gives the focus back', (key) => {
    down(select);
    pressKeyOn(menu()!, 'Home');
    expect(pressKeyOn(menu()!, key).defaultPrevented).toBe(true);
    expect(menu()).toBeNull();
    expect(told).toEqual(['input s', 'change s']);
    expect(document.activeElement).toBe(select);
    expect(select.getAttribute('aria-expanded')).toBe('false');
  });

  it('leaves a disabled option alone when it is clicked', () => {
    down(select);
    click(options()[2]!);
    expect([options().length, told]).toEqual([4, []]);
  });

  it('closes on a disabled option chosen by key, and changes nothing', () => {
    down(select);
    pressKeyOn(menu()!, 'ArrowDown');
    pressKeyOn(menu()!, 'Enter');
    expect([menu(), told]).toEqual([null, []]);
  });

  it('says nothing when the chosen option is chosen again', () => {
    down(select);
    click(options()[1]!);
    expect([menu(), told]).toEqual([null, []]);
  });

  it('follows the mouse', () => {
    down(select);
    options()[3]!.dispatchEvent(new MouseEvent('mousemove', { bubbles: true }));
    expect(active()).toBe(3);
  });

  it('chooses with a click', () => {
    down(select);
    click(options()[3]!);
    expect(told).toEqual(['input x', 'change x']);
  });
});

describe('the menu of a select field, closing', () => {
  it('closes on Escape with the focus back', () => {
    down(select);
    const event = pressKeyOn(menu()!, 'Escape');
    expect([event.defaultPrevented, menu(), document.activeElement === select]).toEqual([true, null, true]);
  });

  it.each([
    { key: 'Tab', left: 0 },
    { key: 'a', left: 4 },
  ])('leaves the key "$key" to the browser, with $left options still there', ({ key, left }) => {
    down(select);
    expect(pressKeyOn(menu()!, key).defaultPrevented).toBe(false);
    expect(options()).toHaveLength(left);
  });

  it('stays open for a press or a scroll inside it', () => {
    down(select);
    down(options()[0]!);
    menu()!.dispatchEvent(new Event('scroll'));
    expect(options()).toHaveLength(4);
  });

  it.each([
    ['a press elsewhere', () => down(find('button'))],
    ['a press on its own field', () => down(select)],
    ['a resize', () => window.dispatchEvent(new Event('resize'))],
    ['a scroll outside it', () => document.dispatchEvent(new Event('scroll'))],
  ])('closes on %s', (_, close) => {
    down(select);
    close();
    expect(menu()).toBeNull();
  });
});

describe('the menu of a select field, its listeners', () => {
  it.each(['Enter', ' ', 'F4'])('opens from the keyboard on "%s"', (key) => {
    expect(pressKeyOn(select, key).defaultPrevented).toBe(true);
    expect(options()).toHaveLength(4);
  });

  it('opens on Alt and the down arrow', () => {
    select.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', altKey: true, bubbles: true }));
    expect(options()).toHaveLength(4);
  });

  it.each([
    ['the down arrow alone', () => pressKeyOn(select, 'ArrowDown')],
    ['another mouse button', () => down(select, 2)],
    ['a disabled field', () => down(find('#off'))],
    ['a field with many choices', () => down(find('#many'))],
  ])('stays closed for %s', (_, tryIt) => {
    tryIt();
    expect(menu()).toBeNull();
  });

  it('takes its open menu with it', () => {
    down(select);
    page.leave();
    expect(menu()).toBeNull();
  });

  it('leaves the fields to the browser once it is gone', () => {
    page.leave();
    document.body.append(select);
    const event = down(select);
    select.remove();
    expect([event.defaultPrevented, menu()]).toEqual([false, null]);
  });
});
