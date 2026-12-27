// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount, pressKeyOn, wait } from '@/testing/page';
import SitePreloader from './site-preloader';

const intro = () => document.querySelector<HTMLElement>('.site-preloader');
const scrollIsBlocked = () => {
  const wheel = new Event('wheel', { cancelable: true });
  window.dispatchEvent(wheel);
  return wheel.defaultPrevented;
};

describe('the opening animation', () => {
  let page: ReturnType<typeof mount> | undefined;
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    page?.leave();
    delete document.documentElement.dataset.skipPreloader;
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it.each([
    { ms: 2399, blocked: true, pointer: 'auto' },
    { ms: 2400, blocked: false, pointer: 'none' },
  ])('after $ms ms holds the page still: $blocked', async ({ ms, blocked, pointer }) => {
    page = mount(<SitePreloader />);
    await wait(ms);
    expect([scrollIsBlocked(), intro()?.style.pointerEvents]).toEqual([blocked, pointer]);
  });

  it('is gone after 2700 ms', async () => {
    page = mount(<SitePreloader />);
    await wait(2700);
    expect(intro()).toBeNull();
  });

  it.each([
    { key: 'Escape', leaves: true },
    { key: 'Enter', leaves: false },
  ])('leaves at once on $key: $leaves', ({ key, leaves }) => {
    page = mount(<SitePreloader />);
    pressKeyOn(window, key);
    expect([intro() === null, scrollIsBlocked()]).toEqual([leaves, !leaves]);
  });

  it('never blocks a page that asked to skip it', () => {
    document.documentElement.dataset.skipPreloader = '1';
    page = mount(<SitePreloader />);
    expect(intro()).toBeNull();
    expect(scrollIsBlocked()).toBe(false);
  });

  it('lets the page go when it is taken away early', () => {
    mount(<SitePreloader />).leave();
    expect(scrollIsBlocked()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });
});
