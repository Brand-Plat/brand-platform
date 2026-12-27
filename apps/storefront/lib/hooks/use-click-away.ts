'use client';

import { type RefObject, useEffect, useRef } from 'react';

/** While `open`: a click outside the element, or Escape, closes it. */
export function useClickAway(box: RefObject<HTMLElement | null>, open: boolean, close: () => void) {
  const latest = useRef(close);
  useEffect(() => {
    latest.current = close;
  });
  useEffect(() => {
    if (!open) return;
    const onClick = (event: MouseEvent) => !box.current?.contains(event.target as Node) && latest.current();
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && latest.current();
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [box, open]);
}
