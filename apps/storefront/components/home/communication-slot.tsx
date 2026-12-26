'use client';

import { Children, type ReactNode, useLayoutEffect, useState } from 'react';

const chosen = new Map<string, number>();

function choose(slot: string, count: number) {
  const made = chosen.get(slot);
  if (made !== undefined) return made;
  const key = `communication-slot:${slot}`;
  let next: number;
  try {
    const last = Number(window.localStorage.getItem(key));
    next = Number.isInteger(last) && last >= 0 ? (last + 1) % count : 0;
    window.localStorage.setItem(key, String(next));
  } catch {
    next = Math.floor(Math.random() * count);
  }
  chosen.set(slot, next);
  return next;
}

export default function CommunicationSlot({ slot, children }: { slot: string; children: ReactNode }) {
  const options = Children.toArray(children);
  const [index, setIndex] = useState(0);
  useLayoutEffect(() => {
    if (options.length > 1) setIndex(choose(slot, options.length));
  }, [slot, options.length]);
  return options[index] ?? null;
}
