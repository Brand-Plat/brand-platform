'use client';

import { useEffect, useState } from 'react';

/** A value this browser keeps (localStorage…): null until it's read after the first paint, then read again on each of these window events. */
export function useBrowserValue<T>(read: () => T, ...events: string[]): [T | null, (value: T) => void] {
  const [value, setValue] = useState<T | null>(null);
  const key = events.join(' ');
  useEffect(() => {
    const update = () => setValue(read());
    update();
    const names = key ? key.split(' ') : [];
    names.forEach((name) => window.addEventListener(name, update));
    return () => names.forEach((name) => window.removeEventListener(name, update));
  }, [key]);
  return [value, setValue];
}
