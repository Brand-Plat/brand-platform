'use client';

import { useCallback, useState } from 'react';
import type { CardSizes } from '@/app/api/card-sizes/route';
import type { BoardCard } from '@/components/board/board-items';
import BoardSizeDialog from '@/components/board/board-size-dialog';
import type { ProductSize } from '@/components/product/types';
import { addToBag } from '@/lib/client/bag';
import { loginUrl } from '@/lib/client/login';
import { readReminder, writeReminder } from '@/lib/client/reminders';
import { signedInHere } from '@/lib/client/session';
import { showToast } from '@/lib/client/toast';

type Sizing = { item: BoardCard; sizes: CardSizes; reminder: string | null };

async function sizesOf(item: BoardCard): Promise<CardSizes | null> {
  try {
    const r = await fetch(`/api/card-sizes?p=${encodeURIComponent(new URL(item.href, window.location.href).pathname)}`);
    return r.ok ? ((await r.json()) as CardSizes) : null;
  } catch {
    return null;
  }
}

async function addSize(sizes: CardSizes, size: ProductSize) {
  if (!(await addToBag({ href: sizes.path, size: size.label }, false))) return;
  showToast('In your bag', { label: 'See bag', href: '/cart' }, true);
}

const nameOf = ({ item, sizes }: Sizing) => (sizes.colour ? `${item.name} - ${sizes.colour}` : item.name);

export function useItemToBag() {
  const [sizing, setSizing] = useState<Sizing | null>(null);
  const [open, setOpen] = useState(false);
  const [opened, setOpened] = useState(0);
  const close = useCallback(() => setOpen(false), []);

  const bag = useCallback(async (item: BoardCard) => {
    const sizes = await sizesOf(item);
    if (!sizes) {
      window.location.href = item.href;
      return;
    }
    if (sizes.sizes.length === 1 && sizes.sizes[0]!.available) return addSize(sizes, sizes.sizes[0]!);
    setSizing({ item, sizes, reminder: readReminder(sizes.path) });
    setOpened((k) => k + 1);
    setOpen(true);
  }, []);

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
