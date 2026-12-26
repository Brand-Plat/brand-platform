'use client';

import { useSyncExternalStore } from 'react';

export type ColourPreview = { name: string; image: string };

let current: ColourPreview | null = null;
const listeners = new Set<() => void>();

export function setColourPreview(preview: ColourPreview | null) {
  if (preview?.image === current?.image) return;
  current = preview;
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useColourPreview = (): ColourPreview | null =>
  useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
