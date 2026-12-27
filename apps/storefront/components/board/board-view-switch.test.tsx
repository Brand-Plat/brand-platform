// @vitest-environment happy-dom
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { control, mount, press, pressKey } from '@/testing/page';
import BoardViewSwitch from './board-view-switch';

type Router = NonNullable<ComponentProps<typeof AppRouterContext.Provider>['value']>;

let page: ReturnType<typeof mount> | undefined;
afterEach(() => page?.leave());

function start() {
  const asked: string[] = [];
  const draw = (list: boolean) => (
    <AppRouterContext.Provider value={router}>
      <BoardViewSwitch path="/boards/b1" list={list} />
    </AppRouterContext.Provider>
  );
  const router = {
    push: (href: string) => {
      asked.push(href);
      page?.show(draw(href.endsWith('list')));
    },
  } as unknown as Router;
  page = mount(draw(false));
  return asked;
}

describe('the Grid and Gallery switch', () => {
  it('stays with the view it shows', async () => {
    const asked = start();
    await press(control('Grid'));
    expect(asked).toEqual([]);
  });

  it('asks for the other view', async () => {
    const asked = start();
    await press(control('Gallery'));
    expect(asked).toEqual(['/boards/b1?viewMode=list']);
    expect(control('Gallery').getAttribute('aria-checked')).toBe('true');
  });
});

describe('the arrow keys on the Grid and Gallery switch', () => {
  it.each(['ArrowRight', 'ArrowDown'])('moves the focus on to the view %s chooses', async (key) => {
    const asked = start();
    control('Grid').focus();
    await pressKey(key);
    expect(asked).toEqual(['/boards/b1?viewMode=list']);
    expect(document.activeElement).toBe(control('Gallery'));
  });

  it.each(['ArrowLeft', 'ArrowUp'])('moves the focus back to the view %s chooses', async (key) => {
    const asked = start();
    await press(control('Gallery'));
    await pressKey(key);
    expect(asked.at(-1)).toBe('/boards/b1?viewMode=grid');
    expect(document.activeElement).toBe(control('Grid'));
    expect(control('Grid').tabIndex).toBe(0);
  });

  it.each([
    ['ArrowRight', true],
    ['ArrowDown', true],
    ['ArrowLeft', true],
    ['ArrowUp', true],
    ['PageDown', false],
  ])('on %s keeps the page from scrolling: %s', async (key, kept) => {
    start();
    control('Grid').focus();
    const pressed = await pressKey(key);
    expect(pressed.defaultPrevented).toBe(kept);
  });

  it.each(['altKey', 'ctrlKey', 'metaKey'])('leaves an arrow pressed with %s to the browser', async (held) => {
    const asked = start();
    control('Grid').focus();
    const pressed = await pressKey('ArrowRight', { [held]: true });
    expect([asked, pressed.defaultPrevented]).toEqual([[], false]);
  });
});
