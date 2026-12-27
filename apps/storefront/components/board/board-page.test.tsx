// @vitest-environment happy-dom
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import { act, type ComponentProps } from 'react';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { find, mount } from '@/components/ui/mount-for-test';
import { clearShop, stubLocation, stubShop } from '@/components/ui/shop-for-test';
import type { Board, BoardItem } from '@/lib/data/types';
import BoardPage from './board-page';

type Router = NonNullable<ComponentProps<typeof AppRouterContext.Provider>['value']>;
const router = { push: () => {}, replace: () => {}, prefetch: () => {} } as unknown as Router;

const shoe: BoardItem = {
  key: 'one',
  sku: 'sku-one',
  href: '/one.html',
  brand: 'Alpha',
  name: 'Shoe',
  colour: null,
  image: null,
  flags: [],
  price: [],
  video: false,
  sale: false,
  category: 'SHOES',
} as unknown as BoardItem;
const board: Board = {
  id: 'b1',
  path: '/boards/b1',
  title: 'Shoes',
  description: null,
  owner: { name: 'Test shop', avatar: null, href: null },
  updated: null,
  filters: [],
  items: [shoe],
};
const Page = ({ phone = false, list = false }: { phone?: boolean; list?: boolean }) => (
  <AppRouterContext.Provider value={router}>
    <BoardPage board={board} selected={shoe} gallery={[]} phone={phone} list={list} />
  </AppRouterContext.Provider>
);

let page: ReturnType<typeof mount>;
beforeEach(() => {
  stubLocation('/boards/b1');
  stubShop(null);
  page = mount(<Page />);
});
afterEach(() => {
  page.leave();
  clearShop();
});

const pointAtItemMenu = () =>
  act(async () =>
    find('[data-opens="item-menu"]').dispatchEvent(
      new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }),
    ),
  );
const menuTitle = () => document.querySelector('[data-board-popover] h2')?.textContent;

it('opens the menu of the item it shows', async () => {
  await pointAtItemMenu();
  expect(menuTitle()).toBe('More options');
});

it.each([
  ['the Gallery view', { list: true }],
  ['a phone', { phone: true }],
])('closes the item’s menu when it changes to %s, which has no button for it', async (_, view) => {
  await pointAtItemMenu();
  page.show(<Page {...view} />);
  expect(menuTitle()).toBeUndefined();
});
