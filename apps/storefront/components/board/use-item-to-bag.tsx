'use client';

import { useCallback, useRef, useState } from 'react';
import type { CardSizes } from '@/app/api/card-sizes/route';
import type { BoardCard } from '@/components/board/board-items';
import BoardSizeDialog from '@/components/board/board-size-dialog';
import { goTo } from '@/components/board/menu-row';
import { useLastQuestion } from '@/components/board/use-last-question';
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

const offerProduct = (item: BoardCard) =>
  showToast(`${item.name} can’t be added from here.`, { label: 'View product', href: item.href });

const onlySize = (sizes: CardSizes) => {
  const [size, ...others] = sizes.sizes;
  return size?.available && others.length === 0 ? size : null;
};

function useAdds() {
  const running = useRef(0);
  const add = useCallback(async (sizes: CardSizes, size: ProductSize) => {
    running.current += 1;
    await addSize(sizes, size).finally(() => {
      running.current -= 1;
    });
  }, []);
  const isAdding = useCallback(() => running.current > 0, []);
  return { add, isAdding };
}

function useBagButton(ask: (sizing: Sizing) => void, { add, isAdding }: ReturnType<typeof useAdds>) {
  const { pressed, lookedUp, isLooking, isLastPress } = useLastQuestion();
  const busy = useRef(new Set<string>());

  const look = useCallback(
    async (item: BoardCard) => {
      const sizes = await fetchCardSizes(item.href);
      if (sizes === 'unreachable') {
        showToast(unreachable(item.name));
        return lookedUp(item.key, null);
      }
      if (sizes === 'none') {
        const alone = isLastPress(item.key) && busy.current.size === 1 && !isAdding();
        const asks = lookedUp(item.key, null);
        return alone && !asks ? goTo(item.href) : offerProduct(item);
      }
      const only = onlySize(sizes);
      lookedUp(item.key, only ? null : () => ask({ item, sizes, reminder: readReminder(sizes.path) }));
      if (only) await add(sizes, only);
    },
    [ask, add, isAdding, lookedUp, isLastPress],
  );
  return useCallback(
    async (item: BoardCard) => {
      const { key } = item;
      if (!busy.current.has(key) || isLooking(key)) pressed(key);
      if (busy.current.has(key)) return;
      busy.current.add(key);
      await look(item).finally(() => busy.current.delete(key));
    },
    [look, pressed, isLooking],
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

  const adds = useAdds();
  const bag = useBagButton(ask, adds);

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
    if (!sizing || !open) return;
    if (!size.available) return remind(sizing, size);
    setOpen(false);
    void adds.add(sizing.sizes, size);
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
