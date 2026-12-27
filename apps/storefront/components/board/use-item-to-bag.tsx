'use client';

import { useCallback, useRef, useState } from 'react';
import type { CardSizes } from '@/app/api/card-sizes/route';
import type { BoardCard } from '@/components/board/board-items';
import BoardSizeDialog from '@/components/board/board-size-dialog';
import type { ProductSize } from '@/components/product/types';
import { addToBag } from '@/lib/client/bag';
import { fetchCardSizes, unreachable } from '@/lib/client/card-sizes';
import { loginUrl } from '@/lib/client/login';
import { readReminder, writeReminder } from '@/lib/client/reminders';
import { signedInHere } from '@/lib/client/session';
import { showToast } from '@/lib/client/toast';
import { CART } from '@/lib/utils/paths';

type Sizing = { item: BoardCard; sizes: CardSizes; reminder: string | null };

async function addSize(sizes: CardSizes, size: ProductSize) {
  if (!(await addToBag({ href: sizes.path, size: size.label }, false))) return;
  showToast('In your bag', { label: 'See bag', href: CART }, true);
}

const nameOf = ({ item, sizes }: Sizing) => (sizes.colour ? `${item.name} - ${sizes.colour}` : item.name);

function useBagButton(ask: (sizing: Sizing) => void) {
  const latest = useRef<string | null>(null);
  const waiting = useRef(new Set<string>());

  const look = useCallback(
    async (item: BoardCard) => {
      const sizes = await fetchCardSizes(item.href);
      if (typeof sizes === 'object' && sizes.sizes.length === 1 && sizes.sizes[0]?.available) {
        return addSize(sizes, sizes.sizes[0]);
      }
      if (sizes === 'unreachable') return showToast(unreachable(item.name));
      if (latest.current !== item.key) return;
      if (sizes !== 'none') return ask({ item, sizes, reminder: readReminder(sizes.path) });
      window.location.href = item.href;
    },
    [ask],
  );
  return useCallback(
    async (item: BoardCard) => {
      latest.current = item.key;
      if (waiting.current.has(item.key)) return;
      waiting.current.add(item.key);
      await look(item).finally(() => waiting.current.delete(item.key));
    },
    [look],
  );
}

/** The bag button of a board’s items, and the dialog that asks for a size; `onAsk` runs as that opens. */
export function useItemToBag(onAsk: () => void) {
  const [sizing, setSizing] = useState<Sizing | null>(null);
  const [open, setOpen] = useState(false);
  const [opened, setOpened] = useState(0);
  const close = useCallback(() => setOpen(false), []);
  const ask = useCallback(
    (next: Sizing) => {
      onAsk();
      setSizing(next);
      setOpened((k) => k + 1);
      setOpen(true);
    },
    [onAsk],
  );

  const bag = useBagButton(ask);

  const remind = (now: Sizing, size: ProductSize) => {
    if (!signedInHere()) {
      window.location.href = loginUrl();
      return;
    }
    const next = now.reminder === size.sku ? null : size.sku;
    writeReminder(now.sizes.path, next);
    setSizing({ ...now, reminder: next });
    setOpen(false);
    showToast(next ? 'Reminder on' : 'Reminder off', undefined, Boolean(next));
  };
  const pick = (size: ProductSize) => {
    if (!sizing) return;
    if (!size.available) return remind(sizing, size);
    setOpen(false);
    void addSize(sizing.sizes, size);
  };

  const sizeDialog = (
    <BoardSizeDialog
      key={opened}
      open={open}
      name={sizing ? nameOf(sizing) : ''}
      sizes={sizing?.sizes ?? null}
      reminder={sizing?.reminder ?? null}
      onPick={pick}
      onClose={close}
    />
  );
  return { bag, sizeDialog };
}
