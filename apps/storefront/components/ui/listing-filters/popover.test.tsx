// @vitest-environment happy-dom
import { act, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Selection } from '@/lib/utils/filter-query';
import { control, dialog, find, isChecked, mount, press, pressKey } from '@/testing/page';
import { Popover } from './popover';

const NONE: Selection = { values: {}, range: {}, toggles: [], sort: 'POPULARITY' };

let page: ReturnType<typeof mount>;
let top: number;

function Filter() {
  const [opener, setOpener] = useState<HTMLElement | null>(null);
  const [draft, setDraft] = useState<Selection>({ ...NONE, sort: 'SALE' });
  const close = () => setOpener(null);
  return (
    <div data-sticky-bar="">
      <button type="button" onClick={(e) => setOpener(e.currentTarget)}>
        Order
      </button>
      <button type="button">Next to it</button>
      {opener && (
        <Popover
          id="sort-pop"
          button={null}
          anchor={opener.getBoundingClientRect()}
          el={opener}
          draft={draft}
          applied={NONE}
          onDraft={setDraft}
          onSave={close}
          onClose={close}
        />
      )}
    </div>
  );
}

describe('the pop-up of a listing filter', () => {
  beforeEach(async () => {
    top = 100;
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => new DOMRect(50, top, 80, 40));
    page = mount(<Filter />);
    await press(control('Order'));
  });
  afterEach(() => {
    page.leave();
    vi.restoreAllMocks();
  });

  it('takes the focus', () => {
    expect(document.activeElement).toBe(find('#sort-pop'));
  });

  it('closes on Escape, and gives the focus back', async () => {
    await pressKey('Escape');
    expect(dialog('Sort by')).toBeNull();
    expect(document.activeElement).toBe(control('Order'));
  });

  it('closes on a press outside, and leaves the focus where that put it', async () => {
    await press(control('Next to it'));
    expect(dialog('Sort by')).toBeNull();
    expect(document.activeElement).toBe(control('Next to it'));
  });

  it('stays open on a press inside, which resets the order', async () => {
    await press(control('reset the Sort by filter'));
    expect(isChecked('Most popular')).toBe(true);
  });

  it('hangs on the page under its button', () => {
    expect(find('#sort-pop').style.position).toBe('absolute');
  });

  it('stays under its button once the bar sticks to the top', () => {
    top = 0;
    act(() => void window.dispatchEvent(new Event('scroll')));
    expect(find('#sort-pop').style.position).toBe('fixed');
    expect(find('#sort-pop').style.transform).toBe('translate(8px, 58px)');
  });
});
