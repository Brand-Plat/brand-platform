// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { all, control, dialog, find, isChecked, isDisabled, mount, press, type } from '@/components/ui/mount-for-test';
import { NO_FILTER, setBoardSelection, useBoardSelection } from '@/lib/utils/board-filter';
import BoardFilters from './board-filters';

const Applied = () => <output>{JSON.stringify(useBoardSelection())}</output>;
const applied = () => JSON.parse(find('output').innerHTML);

let page: ReturnType<typeof mount>;
beforeEach(() => {
  page = mount(
    <>
      <BoardFilters filters={['Sort by', 'Offers', 'Category', 'Brands']} brands={['Alpha', 'Beta']} />
      <Applied />
    </>,
  );
});
afterEach(() => {
  page.leave();
  act(() => setBoardSelection(NO_FILTER));
});

describe('the board filters on a wide screen', () => {
  it('start from what is applied', async () => {
    await press(control('Offers'));
    expect(isChecked('All prices')).toBe(true);
    expect(isDisabled('Reset')).toBe(true);
    expect(isDisabled('Save')).toBe(true);
  });

  it('apply nothing before it is saved', async () => {
    await press(control('Offers'));
    await press(control('Deals'));
    expect(isChecked('Deals')).toBe(true);
    expect(applied()).toEqual(NO_FILTER);
  });

  it('apply one choice of a filter once it is saved', async () => {
    await press(control('Offers'));
    await press(control('Deals'));
    await press(control('Save'));
    expect(applied()).toEqual({ ...NO_FILTER, offers: 'Deals' });
    expect(dialog('Offers')).toBeNull();
  });

  it('apply several kinds, count them, and take one back', async () => {
    await press(control('Category'));
    await press(control('Shoes'));
    await press(control('Sports'));
    await press(control('Shoes'));
    await press(control('Save'));
    expect(applied()).toEqual({ ...NO_FILTER, category: ['SPORTS'] });
    expect(all('Category 1')).toHaveLength(1);
  });

  it('find a brand by a part of its name', async () => {
    await press(control('Brands'));
    const search = find('[aria-label="Search brands"]');
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(search, ' ALP');
      search.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect([all('Alpha').length, all('Beta').length]).toEqual([1, 0]);
  });
});

describe('dropping the draft of a board filter', () => {
  it.each([
    ['Sort by', 'Custom'],
    ['Category', 'Shoes'],
    ['Brands', 'Beta'],
  ])('is what Reset does in %s', async (filter, choice) => {
    await press(control(filter));
    await press(control(choice));
    await press(control('Reset'));
    expect(isChecked(choice)).toBe(false);
    expect(isDisabled('Save')).toBe(true);
  });

  it.each([
    ['Escape', () => type('Escape')],
    ['a press outside', () => press(document.body)],
    ['its own button', () => press(control('Offers'))],
  ])('is what %s does', async (_, close) => {
    await press(control('Offers'));
    await press(control('Deals'));
    await close();
    expect(dialog('Offers')).toBeNull();
    expect(applied()).toEqual(NO_FILTER);
  });
});
