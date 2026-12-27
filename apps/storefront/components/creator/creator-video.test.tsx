// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { click, find, mount, point } from '@/components/site/mount.testing';
import CreatorVideo from './creator-video';

const video = () => find<HTMLVideoElement>('video');

let page: ReturnType<typeof mount>;
let near: (isIntersecting: boolean) => void;
let watching: boolean;
beforeEach(() => {
  vi.stubGlobal('navigator', { ...navigator, vendor: 'Apple', userAgent: 'test' });
  vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockReturnValue('maybe');
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(told: (entries: { isIntersecting: boolean }[]) => void) {
        near = (isIntersecting) => act(() => told([{ isIntersecting }]));
      }
      observe() {
        watching = true;
      }
      disconnect() {
        watching = false;
      }
    },
  );
  page = mount(<CreatorVideo id="v" stream="/clip.m3u8" label="A look" href="/look/" shop />);
});
afterEach(() => {
  page.unmount();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('a creator’s video, loading', () => {
  it('loads nothing while it is far away', () => {
    expect([watching, video().getAttribute('src')]).toEqual([true, null]);
  });

  it('loads once it is near', () => {
    near(true);
    expect([video().getAttribute('src'), video().hasAttribute('data-loaded')]).toEqual(['/clip.m3u8', false]);
  });

  it('shows itself once there is a picture', () => {
    near(true);
    act(() => void video().dispatchEvent(new Event('loadeddata')));
    expect(video().hasAttribute('data-loaded')).toBe(true);
  });

  it('stops when it goes out of sight', async () => {
    await act(() => video().play());
    near(false);
    expect(video().paused).toBe(true);
  });

  it('is watched no more once it is gone', () => {
    page.unmount();
    expect(watching).toBe(false);
  });
});

describe('a creator’s video, playing', () => {
  const enter = () => point(find('.post-video'), 'pointerover');
  const leave = () => point(find('.post-video'), 'pointerout', { relatedTarget: document.body });
  const pressButton = () => click(find('button'));

  it.each([
    { after: 'the mouse comes', steps: [enter], paused: false, label: 'Pause' },
    { after: 'the mouse leaves', steps: [enter, leave], paused: true, label: 'Play' },
    { after: 'its button, though the mouse leaves', steps: [enter, pressButton, leave], paused: false, label: 'Pause' },
    { after: 'its button twice', steps: [pressButton, pressButton], paused: true, label: 'Play' },
  ])('after $after its button says $label', ({ steps, paused, label }) => {
    steps.map((step) => step());
    expect([video().paused, find('button').getAttribute('aria-label')]).toEqual([paused, label]);
  });
});
