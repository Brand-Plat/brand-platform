// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import { holdTimeLimits, neverAnswered } from '@/testing/slow-shop';
import { fetchCardSizes } from './card-sizes';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('gives up on a lookup that is not answered in ten seconds', async () => {
  const { limits, runOut } = holdTimeLimits();
  vi.stubGlobal('fetch', (_: string, init?: RequestInit) => neverAnswered(init));
  const sizes = fetchCardSizes('/plain-tee.html');
  runOut();
  expect(await sizes).toBe('unreachable');
  expect(limits).toEqual([10_000]);
});
