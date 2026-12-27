// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import { find, mount } from '@/testing/page';
import PhoneCategoryRow from './phone-category-row';

const AREAS = [
  { label: 'Fashion', href: '/fashion' },
  { label: 'Sports', href: '/sports' },
  { label: 'Designer', href: '/designer' },
];
const PLACES: Record<string, number> = { '/sports': 300, '/designer': 600 };
let page: ReturnType<typeof mount>;

afterEach(() => {
  page.leave();
  vi.restoreAllMocks();
});

it.each([
  ['the current area', 'Sports', ['/sports'], 300],
  ['nothing when no area is current', 'Beauty', [], 0],
])('marks and brings into view %s', (_, active, marked, moved) => {
  vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (this: HTMLElement) {
    return PLACES[this.getAttribute('href') ?? ''] ?? 0;
  });
  page = mount(<PhoneCategoryRow items={AREAS} active={active} />);
  const links = [...document.querySelectorAll('[aria-current="page"]')].map((link) => link.getAttribute('href'));
  expect(links).toEqual(marked);
  expect(find('ul').scrollLeft).toBe(moved);
});
