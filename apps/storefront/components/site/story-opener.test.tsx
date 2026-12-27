// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { click, find, mount, pressKeyOn, wait } from '@/testing/page';
import StoryOpener from './story-opener';

const SAVED = ['one', 'two'];
const card = (carousel: string, entity: string) => (
  // biome-ignore lint/a11y/useSemanticElements: the shop's story cards are drawn like this.
  <div
    role="button"
    tabIndex={0}
    aria-haspopup="dialog"
    data-scroll-id={`${carousel}__ern:${entity}`}
    aria-label={`${carousel} ${entity}`}
  >
    <img src={`/${entity}.jpg?imwidth=300`} alt="" />
  </div>
);
const player = () => document.querySelector('.story-player');
const covers = () =>
  [...document.querySelectorAll<HTMLElement>('.story-player__light span')].map((s) => s.style.cssText);
const sidNow = () => new URL(window.location.href).searchParams.get('sid');

let page: ReturnType<typeof mount> | undefined;
const draw = () => {
  page = mount(
    <>
      {card('top', 'one')}
      {card('top', 'two')}
      {card('low', 'two')}
      <StoryOpener savedIds={SAVED} sponsors={{}} />
    </>,
  );
};
beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState(null, '', '/women-home');
  vi.stubGlobal('fetch', async () => Response.json({ title: 'A story', slides: [{ layout: 'card', title: 'Hi' }] }));
});
afterEach(() => {
  page?.leave();
  page = undefined;
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const leavePage = () => {
  page!.leave();
  page = undefined;
};

describe('opening a story from its card', () => {
  beforeEach(draw);

  it('shows no story before one is asked for', () => {
    expect(player()).toBeNull();
  });

  it('opens on the clicked story, with the others of its row around it', async () => {
    click(find('[aria-label="top two"] img'));
    await wait(30);
    expect(sidNow()).toBe('ern:two');
    expect(covers()).toHaveLength(2);
    expect(covers()[0]).toContain('/one.jpg?imwidth=750');
  });

  it.each([
    { key: 'Enter', opens: true },
    { key: ' ', opens: true },
    { key: 'a', opens: false },
  ])('the key "$key" opens it: $opens', ({ key, opens }) => {
    const event = pressKeyOn(find('[aria-label="low two"]'), key);
    expect([event.defaultPrevented, player() !== null]).toEqual([opens, opens]);
  });

  it('closes on Escape', async () => {
    click(find('[aria-label="top one"]'));
    await wait(30);
    pressKeyOn(document, 'Escape');
    await wait(300);
    expect(player()).toBeNull();
  });

  it('opens nothing once it is gone', () => {
    const one = find('[aria-label="top one"]');
    leavePage();
    document.body.append(one);
    const event = pressKeyOn(one, 'Enter');
    one.remove();
    expect(event.defaultPrevented).toBe(false);
  });
});

describe('opening the story an address names', () => {
  beforeEach(async () => {
    window.history.replaceState(null, '', '/women-home?cid=low&sid=ern:two&slid=x&keep=1');
    draw();
    await wait(30);
  });

  it('takes it from the row the address names', () => {
    expect([sidNow(), covers().length]).toEqual(['ern:two', 1]);
  });

  it('leaves the rest of the address as it was', () => {
    leavePage();
    expect(window.location.search).toBe('?keep=1');
  });
});
