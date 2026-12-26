'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { BoardCard } from '@/components/board/board-items';
import { BoardMenu, goTo, itemKeyOf, MENU_BUTTONS, Row, useBoardMenu } from '@/components/board/board-menu';
import { useItemToBag } from '@/components/board/use-item-to-bag';
import { Report } from '@/components/product/dialogs/report';
import SiteDialog from '@/components/ui/site-dialog';
import { loginUrl } from '@/lib/client/login';
import { showToast } from '@/lib/client/toast';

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
  bag: (item: BoardCard) => void;
  openMenu: (b: HTMLElement) => void;
  openItem: (item: BoardCard, b: HTMLElement) => void;
};

function perform(b: HTMLElement, items: BoardCard[], { bag, openMenu, openItem }: Actions): boolean {
  const label = b.getAttribute('aria-label');
  const onPage = PAGE_BUTTONS.get(label);
  if (onPage) {
    onPage();
    return true;
  }
  if (label === 'Add to bag' && b.dataset.boardItem) {
    const found = items.find((i) => i.key === b.dataset.boardItem);
    if (found) bag(found);
    return true;
  }
  if (b.matches(MENU_BUTTONS)) {
    if (b.getAttribute('aria-expanded') !== 'true') openMenu(b);
    return true;
  }
  if (label !== 'More options') return false;
  const key = itemKeyOf(b);
  const found = items.find((i) => i.key === key);
  if (found) openItem(found, b);
  return !!found;
}

function useBoardButtons(items: BoardCard[], { bag, openMenu, openItem }: Actions) {
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const b = (e.target as Element).closest?.<HTMLElement>('button');
      if (!b?.closest('main')) return;
      if (perform(b, items, { bag, openMenu, openItem })) e.preventDefault();
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [items, bag, openMenu, openItem]);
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
          <Row id="view_product" icon="eye" label="View product" onClick={() => goTo(item.href)} />
          <Row id="wishlist" icon="heart" label="Add to favourites" onClick={() => goTo(loginUrl())} />
          <Row
            id="see_similar_items"
            icon="similar"
            label="See similar items"
            onClick={() => goTo(`/reco-catalog/${item.sku}/`)}
          />
          <Row id="cart" icon="bag" label="Add to bag" onClick={() => goTo(item.href)} />
          <Row id="add_to_board" icon="board" label="Add to board" onClick={() => goTo(loginUrl())} />
          <Row id="report" icon="flag" label="Report a problem" onClick={onReport} />
        </div>
      </div>
    </div>
  );
}

export default function BoardActions({ items }: { items: BoardCard[] }) {
  const [item, setItem] = useState<BoardCard | null>(null);
  const [legal, setLegal] = useState(false);
  const itemButton = useRef<HTMLElement | null>(null);
  const { bag, sizeDialog } = useItemToBag();
  const { menu, openMenu, closeMenu } = useBoardMenu(items);

  const openItem = useCallback((found: BoardCard, b: HTMLElement) => {
    itemButton.current = b;
    b.setAttribute('aria-expanded', 'true');
    setItem(found);
  }, []);
  const closeItem = useCallback(() => {
    itemButton.current?.setAttribute('aria-expanded', 'false');
    setItem(null);
  }, []);
  useBoardButtons(items, { bag, openMenu, openItem });

  const report = () => setLegal(true);
  return (
    <>
      {sizeDialog}
      {menu && <BoardMenu menu={menu} onClose={closeMenu} onShare={() => void share()} onReport={report} />}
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
