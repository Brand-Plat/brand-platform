'use client';

import { useEffect, useState } from 'react';

/** A value this browser keeps (localStorage…): null until it's read after the first paint, then read again on each of these window events. */
export function useBrowserValue<T>(read: () => T, ...events: string[]): [T | null, (value: T) => void] {
  const [value, setValue] = useState<T | null>(null);
  const key = events.join(' ');
  // biome-ignore lint/correctness/useExhaustiveDependencies: callers pass a new `read` on every render, which would read and render without end.
  useEffect(() => {
    const update = () => setValue(read());
    update();
    const names = key ? key.split(' ') : [];
    for (const name of names) window.addEventListener(name, update);
    return () => {
      for (const name of names) window.removeEventListener(name, update);
    };
  }, [key]);
  return [value, setValue];
}
