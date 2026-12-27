'use client';

import { useCallback, useEffect, useEffectEvent, useState } from 'react';
import type { BoardCard } from '@/components/board/board-items';
import { BoardMenu, type Menu, useBoardMenu } from '@/components/board/board-menu';
import { goTo, MenuRow } from '@/components/board/menu-row';
import { type Opens, useOpened } from '@/components/board/opener';
import { useItemToBag } from '@/components/board/use-item-to-bag';
import { Report } from '@/components/product/dialogs/report';
import SiteDialog from '@/components/ui/site-dialog';
import { loginUrl } from '@/lib/client/login';
import { showToast } from '@/lib/client/toast';
import { similarItemsHref } from '@/lib/utils/paths';

const COPIED = 'Link copied, ready to share';

async function share() {
  try {
    await navigator.clipboard.writeText(window.location.href.split('?')[0]!);
  } catch {}
  showToast(COPIED, undefined, true);
}

function goBack() {
  if (window.history.length > 1) window.history.back();
  else window.location.href = '/';
}

const PAGE_BUTTONS = new Map<string | null, () => void>([
  ['Back icon', goBack],
  ['Share board button', () => void share()],
  ['Follow board', () => goTo(loginUrl())],
]);

type Actions = {
  bag: (item: BoardCard) => Promise<void>;
  openMenu: (b: HTMLElement) => void;
  openItem: (item: BoardCard) => void;
};

function perform(b: HTMLElement, items: BoardCard[], actions: Actions): boolean {
  const label = b.getAttribute('aria-label');
  const onPage = PAGE_BUTTONS.get(label);
  if (onPage) {
    onPage();
    return true;
  }
  const found = items.find((i) => i.key === b.dataset.boardItem);
  if (label === 'Add to bag' && b.dataset.boardItem) {
    if (found) void actions.bag(found);
    return true;
  }
  if (b.dataset.opens === 'item-options') {
    if (found) actions.openItem(found);
    return !!found;
  }
  if (!b.dataset.opens) return false;
  actions.openMenu(b);
  return true;
}

function useBoardButtons(items: BoardCard[], actions: Actions) {
  const onClick = useEffectEvent((e: MouseEvent) => {
    const b = (e.target as Element).closest?.<HTMLElement>('button');
    if (b?.closest('main') && perform(b, items, actions)) e.preventDefault();
  });
  useEffect(() => {
    const click = (e: MouseEvent) => onClick(e);
    document.addEventListener('click', click);
    return () => document.removeEventListener('click', click);
  }, []);
}

function ItemOptions({ item, onReport }: { item: BoardCard; onReport: () => void }) {
  return (
    <div className="board-options">
      {item.image && <img draggable="false" alt={item.image.alt} src={item.image.src} />}
      <div>
        <h2>{item.brand}</h2>
        <p>{item.name}</p>
        {/* biome-ignore lint/a11y/useSemanticElements: a fieldset never gets narrower than its content, which a div does. */}
        <div role="group" aria-label="More options">
          <MenuRow id="view_product" icon="eye" label="View product" onClick={() => goTo(item.href)} />
          <MenuRow id="wishlist" icon="heart" label="Add to favourites" onClick={() => goTo(loginUrl())} />
          <MenuRow
            id="see_similar_items"
            icon="similar"
            label="See similar items"
            onClick={() => goTo(similarItemsHref(item.sku))}
          />
          <MenuRow id="cart" icon="bag" label="Add to bag" onClick={() => goTo(item.href)} />
          <MenuRow id="add_to_board" icon="board" label="Add to board" onClick={() => goTo(loginUrl())} />
          <MenuRow id="report" icon="flag" label="Report a problem" onClick={onReport} />
        </div>
      </div>
    </div>
  );
}

function openedOf(item: BoardCard | null, menu: Menu | null): { opens: Opens; item?: string } | null {
  if (item) return { opens: 'item-options', item: item.key };
  if (menu?.kind === 'item') return { opens: 'item-menu', item: menu.item.key };
  return menu && { opens: 'board-menu' };
}

export default function BoardActions({ items, selected }: { items: BoardCard[]; selected: string | null }) {
  const [item, setItem] = useState<BoardCard | null>(null);
  const [legal, setLegal] = useState(false);
  const { menu, popover, openMenu, closeMenu } = useBoardMenu(items, selected);
  const { bag, sizeDialog } = useItemToBag(closeMenu);
  const closeItem = useCallback(() => setItem(null), []);
  useBoardButtons(items, { bag, openMenu, openItem: setItem });

  const opened = openedOf(item, menu);
  useOpened(opened?.opens ?? null, opened?.item);

  const report = () => setLegal(true);
  return (
    <>
      {sizeDialog}
      {menu && (
        <BoardMenu menu={menu} popover={popover} onClose={closeMenu} onShare={() => void share()} onReport={report} />
      )}
      <SiteDialog open={!!item} onClose={closeItem} size="wide" label="More options" raw>
        {item && (
          <ItemOptions
            item={item}
            onReport={() => {
              closeItem();
              report();
            }}
          />
        )}
      </SiteDialog>
      <SiteDialog open={legal} onClose={() => setLegal(false)}>
        <Report about="board" />
      </SiteDialog>
    </>
  );
}
