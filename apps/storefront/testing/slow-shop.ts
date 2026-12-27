import { vi } from 'vitest';

/** Lets a test decide when a time limit runs out, and notes how long each one was. */
export function holdTimeLimits() {
  const limits: number[] = [];
  let running: AbortController[] = [];
  vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
    limits.push(ms);
    const limit = new AbortController();
    running.push(limit);
    return limit.signal;
  });
  const runOut = () => {
    for (const limit of running) limit.abort(new DOMException('signal timed out', 'TimeoutError'));
    running = [];
  };
  return { limits, runOut };
}

/** A request that is never answered: it only ends when its time limit does. */
export const neverAnswered = (init?: RequestInit) =>
  new Promise<Response>((_, reject) => {
    const end = () => reject(init?.signal?.reason);
    if (init?.signal?.aborted) end();
    else init?.signal?.addEventListener('abort', end);
  });
