'use client';

import { type ComponentProps, useEffect, useSyncExternalStore } from 'react';

export type Opens = 'board-menu' | 'item-menu' | 'item-options';

const listeners = new Set<() => void>();
let openNow: string | null = null;

const idOf = (opens: Opens, item?: string) => `${opens} ${item ?? ''}`;

function setOpenNow(next: string | null) {
  if (openNow === next) return;
  openNow = next;
  for (const tell of listeners) tell();
}

const subscribe = (tell: () => void) => {
  listeners.add(tell);
  return () => void listeners.delete(tell);
};

/** Tells the board's buttons which one of them has something open. */
export function useOpened(opens: Opens | null, item?: string) {
  const id = opens && idOf(opens, item);
  useEffect(() => {
    setOpenNow(id);
    return () => setOpenNow(null);
  }, [id]);
}

type OpenerProps = Omit<ComponentProps<'button'>, 'type'> & { opens: Opens; item?: string };

/** A button of the board that opens a menu or an item's options; BoardActions answers its click. */
export function Opener({ opens, item, ...rest }: OpenerProps) {
  const open = useSyncExternalStore(
    subscribe,
    () => openNow === idOf(opens, item),
    () => false,
  );
  return (
    <button
      {...rest}
      type="button"
      aria-haspopup="dialog"
      aria-expanded={open}
      data-opens={opens}
      data-board-item={item}
    />
  );
}
