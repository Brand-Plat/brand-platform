// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import ProductDialogs from '@/components/product/product-dialogs';
import { control, find, mount, press } from '@/testing/page';
import { card, clearShop, size, stubLocation, stubShop } from '@/testing/shop';

const SIZES = [size('S'), size('M')];
let page: ReturnType<typeof mount>;
afterEach(() => {
  page.leave();
  clearShop();
});

async function addRecommendedSize() {
  await press(find('[data-dialog]'));
  await press(find('[id$="-brand"]'));
  await press(control('Alpha'));
  await press(find('[id$="-size"]'));
  await press(control('M'));
  await press(find('[type="submit"]'));
  await press(control('Add size M to bag'));
}

it('lets the size finder add again when it is reopened while it closes', async () => {
  stubLocation('/plain-tee.html');
  const bagged = stubShop(card(...SIZES));
  page = mount(
    <>
      <button type="button" data-dialog="size-recommendation">
        Find my size
      </button>
      <ProductDialogs
        product={{ brand: 'Alpha' } as Parameters<typeof ProductDialogs>[0]['product']}
        chart={null}
        reviews={null}
        recommendation={{ brands: ['Alpha'], sizes: SIZES }}
      />
    </>,
  );
  await addRecommendedSize();
  await addRecommendedSize();
  await vi.waitFor(() => expect(bagged).toEqual(['sku-M', 'sku-M']));
});
