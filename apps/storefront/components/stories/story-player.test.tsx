// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { click, find, mount, point, pressKeyOn, wait } from '@/testing/page';
import StoryPlayer from './story-player';

const ROW = ['one', 'two', 'three'].map((id) => ({ id, entityId: `ern:${id}`, cover: `/${id}.jpg` }));
const storyOf = (id: string) => ({
  title: `Story ${id}`,
  slides: [
    { layout: 'cover', id: 'a', title: `${id} first`, sponsored: true, link: { label: 'Shop', href: '/x/' } },
    { layout: 'card', id: 'b', title: `${id} second` },
  ],
});
const shown = () => find('.story-slide:not([hidden]) .story-slide__title').textContent;
const button = (label: string) => find(`.story-player [aria-label="${label}"]`);
const outer = (label: string) => find(`.story-player__open > [aria-label="${label}"]`);
const filled = () => document.querySelectorAll('.story-player__bars .is-full').length;

let page: ReturnType<typeof mount>;
let closed: number;
let asked: string[];
const open = async (start = 0, phone = false) => {
  page = mount(
    <StoryPlayer
      row={ROW}
      start={start}
      carousel="top"
      phone={phone}
      sponsors={{ 'ern:one': 'Test label' }}
      onClose={() => closed++}
    />,
  );
  await wait(30);
};
beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState(null, '', '/women-home');
  closed = 0;
  asked = [];
  vi.stubGlobal('fetch', async (url: string) => {
    asked.push(url);
    return Response.json(storyOf(url.split('=')[1]!));
  });
});
afterEach(() => {
  page.leave();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const right = async () => {
  pressKeyOn(document, 'ArrowRight');
  await wait(30);
};
const left = async () => {
  pressKeyOn(document, 'ArrowLeft');
  await wait(30);
};
const inTurn = (steps: (() => Promise<void>)[]) => steps.reduce((before, step) => before.then(step), Promise.resolve());
const isPaused = () => find('.story-player__stage').hasAttribute('data-paused');

describe('the story player, loading', () => {
  it('loads the story and the next one', async () => {
    await open();
    expect(asked).toEqual(['/api/stories?id=one', '/api/stories?id=two']);
  });

  it('loads each story once', async () => {
    await open();
    click(find('.story-player__jump'));
    await wait(30);
    expect(asked).toEqual(['/api/stories?id=one', '/api/stories?id=two', '/api/stories?id=three']);
    expect(shown()).toBe('two first');
  });

  it('shows an empty story, not an error, when it cannot be loaded', async () => {
    vi.stubGlobal('fetch', async () => new Response(null, { status: 500 }));
    await open();
    expect(document.querySelector('.story-player__loading')).toBeNull();
    expect(find('.story-player').getAttribute('aria-label')).toBe('Story');
  });

  it('goes on from a story that could not be loaded', async () => {
    vi.stubGlobal('fetch', async () => new Response(null, { status: 500 }));
    await open();
    await right();
    const places = [...document.querySelectorAll('.story-player__story')];
    expect(places.map((place) => place.hasAttribute('data-open'))).toEqual([false, true, false]);
  });
});

describe('the story player, going on', () => {
  const nextButton = async () => {
    click(outer('Next'));
    await wait(30);
  };

  it.each([
    { after: 'the right arrow', steps: [right], slide: 'one second', full: 1 },
    { after: 'the right arrow and the Next button', steps: [right, nextButton], slide: 'two first', full: 0 },
    { after: 'going to the next story and back', steps: [right, right, left], slide: 'one first', full: 0 },
    { after: 'the left arrow at the very start', steps: [left], slide: 'one first', full: 0 },
  ])('after $after shows "$slide"', async ({ steps, slide, full }) => {
    await open();
    await inTurn(steps);
    expect([shown(), filled()]).toEqual([slide, full]);
  });

  it('moves on by itself after five seconds', async () => {
    await open();
    await wait(5300);
    expect(shown()).toBe('one second');
  });

  it('stays while it is paused', async () => {
    await open();
    await wait(4000);
    click(button('pause: Story one'));
    await wait(5000);
    expect(shown()).toBe('one first');
  });

  it('goes on from where it was paused', async () => {
    await open();
    await wait(4000);
    click(button('pause: Story one'));
    await wait(5000);
    click(button('play: Story one'));
    await wait(1300);
    expect(shown()).toBe('one second');
  });
});

describe('the story player under a finger', () => {
  const half = () => find('.story-player__half--next');
  const hold = async () => {
    point(half(), 'pointerdown');
    await wait(200);
  };
  const letGo = () => {
    point(half(), 'pointerup');
    click(half());
  };
  beforeEach(() => open(0, true));

  it('pauses while it is held', async () => {
    await hold();
    expect(isPaused()).toBe(true);
  });

  it('plays on when let go, and does not take that for a tap', async () => {
    await hold();
    letGo();
    expect([isPaused(), shown()]).toEqual([false, 'one first']);
  });

  it('goes on at a tap after it was held', async () => {
    await hold();
    letGo();
    click(half());
    expect(shown()).toBe('one second');
  });
});

describe('the story player and the page behind it', () => {
  it('keeps the address of the slide while open', async () => {
    await open();
    await right();
    expect(window.location.search).toBe('?cid=top&sid=ern:one&slid=ern:collection:cfl:b');
  });

  it('puts the page’s own address back', async () => {
    await open();
    await right();
    page.leave();
    expect(window.location.search).toBe('');
  });
});

describe('the story player, closing', () => {
  let opener: HTMLButtonElement;
  beforeEach(async () => {
    opener = document.body.appendChild(document.createElement('button'));
    opener.focus();
    await open(2);
  });
  afterEach(() => opener.remove());
  const escapeKey = async () => void pressKeyOn(document, 'Escape');
  const closeButton = async () => click(find('.story-player__close'));
  const lastSlide = async () => {
    await right();
    pressKeyOn(document, 'ArrowRight');
  };

  it('holds the focus while it is open', () => {
    expect(document.activeElement).toBe(find('.story-player'));
  });

  it.each([
    { how: 'Escape', close: escapeKey },
    { how: 'the close button', close: closeButton },
    { how: 'the end of the last story', close: lastSlide },
  ])('gives the focus back at once on $how, before it tells the page', async ({ close }) => {
    await close();
    await wait(224);
    expect(document.activeElement).toBe(opener);
    expect(closed).toBe(0);
  });

  it.each([
    { how: 'Escape', close: escapeKey },
    { how: 'the close button', close: closeButton },
    { how: 'the end of the last story', close: lastSlide },
  ])('tells the page once, when it has faded, on $how', async ({ close }) => {
    await close();
    await wait(225);
    expect(closed).toBe(1);
  });
});

describe('the story player, saying who paid', () => {
  const closeDialog = async () => {
    pressKeyOn(document, 'Escape');
    await wait(300);
  };
  beforeEach(async () => {
    await open();
    click(find('.story-slide__sponsored'));
    await wait(30);
  });

  it('names the sponsor', () => {
    expect(document.body.textContent).toContain('Test label');
  });

  it('stops, and ignores the arrow keys', async () => {
    pressKeyOn(document, 'ArrowRight');
    await wait(6000);
    expect(shown()).toBe('one first');
  });

  it('gives the focus back to the button that asked', async () => {
    await closeDialog();
    expect(document.activeElement).toBe(find('.story-slide__sponsored'));
  });

  it('hears the arrow keys again afterwards', async () => {
    await closeDialog();
    await right();
    expect(shown()).toBe('one second');
  });
});
