'use client';

import { useEffect, useRef, useState } from 'react';

/** A value this browser keeps (localStorage…): null until it's read after the first paint, then read again on each of these window events. */
export function useBrowserValue<T>(read: () => T, ...events: string[]): [T | null, (value: T) => void] {
  const [value, setValue] = useState<T | null>(null);
  const key = events.join(' ');
  const latest = useRef(read);
  useEffect(() => {
    latest.current = read;
  });
  useEffect(() => {
    const update = () => setValue(latest.current());
    update();
    const names = key ? key.split(' ') : [];
    for (const name of names) window.addEventListener(name, update);
    return () => {
      for (const name of names) window.removeEventListener(name, update);
    };
  }, [key]);
  return [value, setValue];
}
