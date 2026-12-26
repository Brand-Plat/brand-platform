// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { find, mount, point, wait } from '@/components/site/mount.testing';
import { addFavourite } from '@/lib/client/favourites';
import FavouritesMenu from './favourites-menu';

describe('the favourites in the header', () => {
  let page: ReturnType<typeof mount>;
  let asked: string[];
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    asked = [];
    vi.stubGlobal('fetch', async (url: string) => {
      asked.push(url);
      return Response.json([{ path: '/d.html', image: '/d.jpg', brand: 'Test label', name: 'Thing d', price: 'Br 1' }]);
    });
    document.cookie = 'signed-in=1';
  });
  afterEach(() => {
    page.unmount();
    localStorage.clear();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  const saved = ['/a.html', '/b.html', '/c.html', '/looks/1/', '/d.html'];
  const open = async () => {
    point(find('[data-testid="wardrobe"]'), 'pointerover');
    await wait(0);
  };

  it('counts every favourite, and asks for no product while it is closed', () => {
    saved.map(addFavourite);
    page = mount(<FavouritesMenu />);
    expect(find('[data-testid="wardrobe"]').getAttribute('aria-label')).toBe('Wish list, 5 Items');
    expect(asked).toEqual([]);
  });

  it('asks for the three newest products once it opens, and draws those it gets', async () => {
    saved.map(addFavourite);
    page = mount(<FavouritesMenu />);
    await open();
    expect(asked).toEqual(['/api/product-cards?p=%2Fd.html&p=%2Fc.html&p=%2Fb.html']);
    expect([...document.querySelectorAll('.favourites-pop__items li')].map((li) => li.childElementCount)).toEqual([
      1, 0, 0,
    ]);
  });

  it('asks nothing when nothing is saved', async () => {
    page = mount(<FavouritesMenu />);
    await open();
    expect(asked).toEqual([]);
    expect(find('.pop-empty').textContent).toContain('Everything you save is kept here');
  });
});
