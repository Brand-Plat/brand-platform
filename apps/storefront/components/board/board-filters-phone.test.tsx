// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NO_FILTER, setBoardSelection, useBoardSelection } from '@/lib/utils/board-filter';
import { all, control, dialog, find, isChecked, isDisabled, mount, press, pressKey } from '@/testing/page';
import BoardFiltersPhone from './board-filters-phone';

const Applied = () => <output>{JSON.stringify(useBoardSelection())}</output>;
const applied = () => JSON.parse(find('output').innerHTML);
const sheet = (name: string) => find(`[role="dialog"][aria-label="${name}"]`);

let page: ReturnType<typeof mount>;
beforeEach(() => {
  vi.spyOn(Element.prototype, 'getClientRects').mockReturnValue([new DOMRect()] as unknown as DOMRectList);
  page = mount(
    <>
      <BoardFiltersPhone brands={['Alpha', 'Beta']} />
      <Applied />
    </>,
  );
});
afterEach(() => {
  page.leave();
  act(() => setBoardSelection(NO_FILTER));
  vi.restoreAllMocks();
});
const isPageHeld = () => [document.documentElement, document.body].some((el) => el.style.overflow === 'hidden');
const openFilter = () => press(control('Filter board'));
const openBrands = () => press(control('See all brands'));

const openWithShoes = async () => {
  await openFilter();
  await press(control('Shoes'));
};
const openBothSheets = async () => {
  await openFilter();
  await openBrands();
};

describe('the board filters on a phone', () => {
  it('apply every choice with "Show items"', async () => {
    await openWithShoes();
    await press(control('Custom'));
    await press(control('Deals'));
    await press(control('Available items only'));
    await press(control('Show items'));
    expect(applied()).toEqual({
      sort: 'Custom',
      availability: 'Only available items',
      offers: 'Deals',
      category: ['SHOES'],
      brands: [],
    });
    expect(dialog('Filter')).toBeNull();
    expect(control('Filter board').textContent).toBe('Filter1');
  });

  it('apply nothing before that', async () => {
    await openWithShoes();
    expect(applied()).toEqual(NO_FILTER);
    expect(isDisabled('Show items')).toBe(false);
  });

  it('have nothing to show or reset at first', async () => {
    await openFilter();
    expect(isDisabled('Show items')).toBe(true);
    expect(all('Reset')).toEqual([]);
  });

  it('forget a choice that was closed instead', async () => {
    await openWithShoes();
    await press(control('Close'));
    await openFilter();
    expect(control('Shoes').getAttribute('aria-checked')).toBe('false');
    expect(applied()).toEqual(NO_FILTER);
  });

  it('reset what is chosen', async () => {
    await openWithShoes();
    await press(control('Reset'));
    expect(control('Shoes').getAttribute('aria-checked')).toBe('false');
    expect(all('Reset')).toEqual([]);
  });
});

describe('picking brands on a phone', () => {
  it('has nothing to save at first', async () => {
    await openBothSheets();
    expect(isDisabled('Save')).toBe(true);
  });

  it('forgets a brand that was closed instead of saved', async () => {
    await openBothSheets();
    await press(control('Beta'));
    await press(control('Close', sheet('Brands')));
    await openBrands();
    expect(isChecked('Beta')).toBe(false);
  });

  it('saves a brand to the draft only', async () => {
    await openBothSheets();
    await press(control('Beta'));
    await press(control('Save'));
    expect(dialog('Brands')).toBeNull();
    expect(control('See all brands1').textContent).toBe('See all brands1');
    expect(applied()).toEqual(NO_FILTER);
  });

  it('applies a saved brand with "Show items"', async () => {
    await openBothSheets();
    await press(control('Beta'));
    await press(control('Save'));
    await press(control('Show items'));
    expect(applied()).toEqual({ ...NO_FILTER, brands: ['Beta'] });
  });
});

describe('Escape in the board filters', () => {
  it('closes only the brands first', async () => {
    await openBothSheets();
    await pressKey('Escape');
    expect(dialog('Brands')).toBeNull();
    expect(sheet('Filter').isConnected).toBe(true);
    expect(isPageHeld()).toBe(true);
  });

  it('closes the filters next, and lets the page go', async () => {
    await openBothSheets();
    await pressKey('Escape');
    await pressKey('Escape');
    expect(dialog('Filter')).toBeNull();
    expect(isPageHeld()).toBe(false);
  });
});

describe('the focus in the board filters', () => {
  it('moves into the filters', async () => {
    await openFilter();
    expect(document.activeElement).toBe(sheet('Filter'));
  });

  it('moves into the brands', async () => {
    await openBothSheets();
    expect(document.activeElement).toBe(sheet('Brands'));
  });

  it('goes back from the brands to their button', async () => {
    await openBothSheets();
    await pressKey('Escape');
    expect(document.activeElement).toBe(control('See all brands'));
  });

  it('goes back from the filters to their button', async () => {
    await openFilter();
    await pressKey('Escape');
    expect(document.activeElement).toBe(control('Filter board'));
  });

  it('goes back after "Show items"', async () => {
    await openWithShoes();
    await press(control('Show items'));
    expect(document.activeElement).toBe(control('Filter board'));
  });

  it('goes back to a button that never had it, as in Safari', async () => {
    await act(async () => control('Filter board').click());
    await press(control('Close'));
    expect(document.activeElement).toBe(control('Filter board'));
  });

  it('goes from the last control to the first with Tab', async () => {
    await openBothSheets();
    control('Beta').focus();
    await pressKey('Tab');
    expect(document.activeElement).toBe(control('Close', sheet('Brands')));
  });

  it('goes from the first control to the last with Shift and Tab', async () => {
    await openBothSheets();
    control('Close', sheet('Brands')).focus();
    await pressKey('Tab', { shiftKey: true });
    expect(document.activeElement).toBe(control('Beta'));
  });
});
