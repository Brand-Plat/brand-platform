// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { control, mount, press, type } from '@/components/ui/mount-for-test';
import ProductGallery from './product-gallery';

const photo = (name: string) => ({ type: 'image' as const, image: `/${name}.png`, thumb: `/${name}-s.png`, alt: name });
const large = () => document.querySelector('.gallery__large img')?.getAttribute('alt');

describe('the pictures of a product', () => {
  let page: ReturnType<typeof mount>;
  afterEach(() => page.leave());

  it.each([
    [1, 'ArrowDown', 2, 'back'],
    [3, 'ArrowDown', 1, 'front'],
    [1, 'ArrowUp', 3, 'side'],
    [2, 'Home', 2, 'back'],
  ])('from picture %i, %s leads to picture %i, focus and all', async (from, key, to, name) => {
    page = mount(<ProductGallery media={[photo('front'), photo('back'), photo('side')]} flags={[]} title="Tee" />);
    await press(control(`Picture ${from} of 3`));
    await type(key);
    expect(large()).toBe(name);
    expect(document.activeElement).toBe(control(`Picture ${to} of 3`));
  });
});
