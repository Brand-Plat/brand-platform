'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { CardSizes } from '@/app/api/card-sizes/route';
import type { BoardCard } from '@/components/board/board-items';
import BoardSizeDialog from '@/components/board/board-size-dialog';
import { Icon, type IconName } from '@/components/icons/icon';
import { Report } from '@/components/product/dialogs/report';
import type { ProductSize } from '@/components/product/types';
import BubbleTail, { tailAt } from '@/components/ui/bubble-tail';
import SiteDialog from '@/components/ui/site-dialog';
import { addToBag } from '@/lib/client/bag';
import { loginUrl } from '@/lib/client/login';
import { readReminder, writeReminder } from '@/lib/client/reminders';
import { signedInHere } from '@/lib/client/session';
import { showToast } from '@/lib/client/toast';

const COPIED = 'Link copied, ready to share';
const POPOVER_WIDTH = 320;
const HEADER_MENU = '[data-testid="header-top-action-bar"] [data-testid="open-menu-button-web"]';
const ITEM_MENU = '[aria-label="Selected item details"] [data-testid="open-menu-button-web"]';

type Popover = { kind: 'board' | 'item'; x: number; y: number; tail: number; item?: BoardCard | undefined };
type Sizing = { item: BoardCard; sizes: CardSizes; reminder: string | null };

async function sizesOf(item: BoardCard): Promise<CardSizes | null> {
  try {
    const r = await fetch(`/api/card-sizes?p=${encodeURIComponent(new URL(item.href, window.location.href).pathname)}`);
    return r.ok ? ((await r.json()) as CardSizes) : null;
  } catch {
    return null;
  }
}

async function addItem({ sizes }: { sizes: CardSizes }, size: ProductSize) {
  if (!(await addToBag({ href: sizes.path, size: size.label }, false))) return;
  showToast('In your bag', { label: 'See bag', href: '/cart' }, true);
}

function Row({ id, icon, label, onClick }: { id: string; icon: IconName; label: string; onClick: () => void }) {
  return (
    <button className="menu-row" type="button" id={id} onClick={onClick}>
      <Icon name={icon} />
      <span>{label}</span>
      <Icon name="chevronRight" />
    </button>
  );
}

async function share() {
  try {
    await navigator.clipboard.writeText(window.location.href.split('?')[0]!);
  } catch {}
  showToast(COPIED, undefined, true);
}

export default function BoardActions({ items }: { items: BoardCard[] }) {
  const [menu, setMenu] = useState<Popover | null>(null);
  const [item, setItem] = useState<BoardCard | null>(null);
  const [legal, setLegal] = useState(false);
  const [sizing, setSizing] = useState<Sizing | null>(null);
  const [sizingOpen, setSizingOpen] = useState(false);
  const [sizingKey, setSizingKey] = useState(0);
  const closeSizing = useCallback(() => setSizingOpen(false), []);

  const bag = useCallback(async (item: BoardCard) => {
    const sizes = await sizesOf(item);
    if (!sizes) {
      window.location.href = item.href;
      return;
    }
    if (sizes.sizes.length === 1 && sizes.sizes[0]!.available) return addItem({ sizes }, sizes.sizes[0]!);
    setSizing({ item, sizes, reminder: readReminder(sizes.path) });
    setSizingKey((k) => k + 1);
    setSizingOpen(true);
  }, []);

  const pick = (size: ProductSize) => {
    if (!sizing) return;
    if (!size.available) {
      if (!signedInHere()) {
        window.location.href = loginUrl();
        return;
      }
      const next = sizing.reminder === size.sku ? null : size.sku;
      writeReminder(sizing.sizes.path, next);
      setSizing({ ...sizing, reminder: next });
      setSizingOpen(false);
      showToast(next ? 'Reminder on' : 'Reminder off', undefined, Boolean(next));
      return;
    }
    setSizingOpen(false);
    void addItem(sizing, size);
  };
  const menuButton = useRef<HTMLElement | null>(null);
  const itemButton = useRef<HTMLElement | null>(null);

  const closeMenu = useCallback(() => {
    menuButton.current?.setAttribute('aria-expanded', 'false');
    setMenu(null);
  }, []);
  const closeItem = useCallback(() => {
    itemButton.current?.setAttribute('aria-expanded', 'false');
    setItem(null);
  }, []);

  const openMenu = useCallback(
    (b: HTMLElement) => {
      const kind = b.matches(HEADER_MENU) ? 'board' : 'item';
      let found: BoardCard | undefined;
      if (kind === 'item') {
        const key =
          b.dataset.boardItem ??
          b.closest('[id^="board-item-"]')?.id.slice('board-item-'.length) ??
          new URLSearchParams(window.location.search).get('item') ??
          undefined;
        found = items.find((i) => i.key === key) ?? items.find((i) => key?.endsWith(i.sku)) ?? items[0];
        if (!found) return;
      }
      if (menuButton.current && menuButton.current !== b) {
        menuButton.current.setAttribute('aria-expanded', 'false');
      }
      const r = b.getBoundingClientRect();
      menuButton.current = b;
      b.setAttribute('aria-expanded', 'true');
      const right = Math.min(r.right + 16, document.documentElement.clientWidth - 12);
      const x = Math.max(12, Math.round(right - POPOVER_WIDTH));
      setMenu({
        kind,
        item: found,
        x: x + Math.round(window.scrollX),
        y: Math.round(r.bottom + window.scrollY),
        tail: tailAt(r.left + r.width / 2 - x, POPOVER_WIDTH),
      });
    },
    [items],
  );

  useEffect(() => {
    const onOver = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const t = e.target as Element;
      const button = t.closest?.<HTMLElement>(`${HEADER_MENU}, ${ITEM_MENU}`);
      const inMenu = !!t.closest?.('[data-board-popover]');
      const current = menuButton.current;
      if (menu && !inMenu && button !== current) closeMenu();
      if (button && !(menu && button === current)) openMenu(button);
    };
    const onLeave = () => {
      if (menu) closeMenu();
    };
    document.addEventListener('pointerover', onOver);
    document.documentElement.addEventListener('pointerleave', onLeave);
    return () => {
      document.removeEventListener('pointerover', onOver);
      document.documentElement.removeEventListener('pointerleave', onLeave);
    };
  }, [menu, openMenu, closeMenu]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const b = (e.target as Element).closest?.<HTMLElement>('button');
      if (!b || !b.closest('main')) return;
      const label = b.getAttribute('aria-label');
      if (label === 'Back icon') {
        if (window.history.length > 1) window.history.back();
        else window.location.href = '/';
      } else if (label === 'Share board button') {
        share();
      } else if (label === 'Follow board') {
        window.location.href = loginUrl();
      } else if (label === 'Add to bag' && b.dataset.boardItem) {
        const found = items.find((i) => i.key === b.dataset.boardItem);
        if (found) bag(found);
      } else if (b.matches(`${HEADER_MENU}, ${ITEM_MENU}`)) {
        if (b.getAttribute('aria-expanded') !== 'true') openMenu(b);
      } else if (label === 'More options') {
        const key = b.dataset.boardItem ?? b.closest('[id^="board-item-"]')?.id.slice('board-item-'.length);
        const found = items.find((i) => i.key === key);
        if (!found) return;
        itemButton.current = b;
        b.setAttribute('aria-expanded', 'true');
        setItem(found);
      } else return;
      e.preventDefault();
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [items, openMenu, bag]);

  return (
    <>
      <BoardSizeDialog
        key={sizingKey}
        open={sizingOpen}
        name={sizing ? (sizing.sizes.colour ? `${sizing.item.name} - ${sizing.sizes.colour}` : sizing.item.name) : ''}
        sizes={sizing?.sizes ?? null}
        reminder={sizing?.reminder ?? null}
        onPick={pick}
        onClose={closeSizing}
      />
      {menu && (
        <BoardOptions at={menu} title={menu.kind === 'board' ? 'Board options' : 'More options'} onClose={closeMenu}>
          {menu.kind === 'board' ? (
            <>
              <Row
                id="board-menu-popup-0"
                icon="plus"
                label="Follow"
                onClick={() => (window.location.href = loginUrl())}
              />
              <Row id="board-menu-popup-1" icon="share" label="Share" onClick={() => (closeMenu(), share())} />
              <Row
                id="board-menu-popup-2"
                icon="flag"
                label="Report a problem"
                onClick={() => (closeMenu(), setLegal(true))}
              />
            </>
          ) : (
            menu.item && (
              <>
                <Row
                  id="board-item-menu-popup-similar-items"
                  icon="similar"
                  label="Similar items"
                  onClick={() => (window.location.href = `/reco-catalog/${menu.item!.sku}/`)}
                />
                <Row
                  id="board-item-menu-popup-wishlist"
                  icon="heart"
                  label="Add to favourites"
                  onClick={() => (window.location.href = loginUrl())}
                />
                <Row
                  id="board-item-menu-popup-add_to_board"
                  icon="board"
                  label="Add to board"
                  onClick={() => (window.location.href = loginUrl())}
                />
                <Row
                  id="board-item-menu-popup-report"
                  icon="flag"
                  label="Report a problem"
                  onClick={() => (closeMenu(), setLegal(true))}
                />
              </>
            )
          )}
        </BoardOptions>
      )}
      <SiteDialog open={!!item} onClose={closeItem} size="wide" label="More options" raw>
        {item && (
          <div className="board-options">
            {item.image && <img draggable="false" alt={item.image.alt} src={item.image.src} />}
            <div>
              <h2>{item.brand}</h2>
              <p>{item.name}</p>
              <div role="group" aria-label="More options">
                <Row
                  id="view_product"
                  icon="eye"
                  label="View product"
                  onClick={() => (window.location.href = item.href)}
                />
                <Row
                  id="wishlist"
                  icon="heart"
                  label="Add to favourites"
                  onClick={() => (window.location.href = loginUrl())}
                />
                <Row
                  id="see_similar_items"
                  icon="similar"
                  label="See similar items"
                  onClick={() => (window.location.href = `/reco-catalog/${item.sku}/`)}
                />
                <Row id="cart" icon="bag" label="Add to bag" onClick={() => (window.location.href = item.href)} />
                <Row
                  id="add_to_board"
                  icon="board"
                  label="Add to board"
                  onClick={() => (window.location.href = loginUrl())}
                />
                <Row id="report" icon="flag" label="Report a problem" onClick={() => (closeItem(), setLegal(true))} />
              </div>
            </div>
          </div>
        )}
      </SiteDialog>
      <SiteDialog open={legal} onClose={() => setLegal(false)}>
        <Report about="board" />
      </SiteDialog>
    </>
  );
}

function BoardOptions({
  at,
  title,
  onClose,
  children,
}: {
  at: { x: number; y: number; tail: number };
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const away = (e: MouseEvent) => {
      const t = e.target as Element;
      if (ref.current?.contains(t) || t.closest?.(`${HEADER_MENU}, ${ITEM_MENU}`)) return;
      onClose();
    };
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', key);
    };
  }, [onClose]);

  return createPortal(
    <div
      ref={ref}
      data-board-popover=""
      tabIndex={-1}
      className="board-menu"
      style={{ width: POPOVER_WIDTH, transform: `translate(${at.x}px, ${at.y}px)` }}
    >
      <div className="pop">
        <BubbleTail x={at.tail} />
        <h2>{title}</h2>
        <div role="group" aria-label={title}>
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}
