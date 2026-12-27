// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import { find, mount } from '@/testing/page';
import AccountNav from './account-nav';

let page: ReturnType<typeof mount>;

afterEach(() => {
  page.leave();
  vi.restoreAllMocks();
});

it.each(['/myaccount/orders', '/myaccount/orders/'])('marks %s as the current page and brings it into view', (path) => {
  vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) {
    return this.getAttribute('href') === '/myaccount/orders/' ? 250 : 0;
  });
  page = mount(<AccountNav path={path} />);
  const marked = [...document.querySelectorAll('[aria-current="page"]')].map((link) => link.getAttribute('href'));
  expect(marked).toEqual(['/myaccount/orders/']);
  expect(find('nav').scrollTop).toBe(250);
});

it('scrolls sideways where the menu is a strip wider than the screen', () => {
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(900);
  vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (this: HTMLElement) {
    return this.getAttribute('href') === '/myaccount/orders/' ? 314 : 0;
  });
  page = mount(<AccountNav path="/myaccount/orders/" />);
  expect(find('nav').scrollLeft).toBe(300);
});
