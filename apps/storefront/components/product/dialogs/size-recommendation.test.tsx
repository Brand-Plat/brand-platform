// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import { control, find, mount, press } from '@/testing/page';
import { card, clearShop, size, stubLocation, stubShop } from '@/testing/shop';
import { SizeRecommendation } from './size-recommendation';

let page: ReturnType<typeof mount>;
afterEach(() => {
  page.leave();
  clearShop();
});

it('adds the size it recommends once when pressed again as it closes', async () => {
  stubLocation('/plain-tee.html');
  const bagged = stubShop(card(size('S'), size('M')));
  page = mount(<SizeRecommendation brands={['Alpha']} sizes={[size('S'), size('M')]} onClose={() => {}} />);
  await press(find('[id$="-brand"]'));
  await press(control('Alpha'));
  await press(find('[id$="-size"]'));
  await press(control('M'));
  await press(find('[type="submit"]'));
  const add = control('Add size M to bag');
  await press(add);
  await press(add);
  await vi.waitFor(() => expect(bagged).not.toEqual([]));
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(bagged).toEqual(['sku-M']);
});
