'use client';

import { type ReactNode, type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { BoardCard } from '@/components/board/board-items';
import { Icon, type IconName } from '@/components/icons/icon';
import BubbleTail, { tailAt } from '@/components/ui/bubble-tail';
import { loginUrl } from '@/lib/client/login';

const POPOVER_WIDTH = 320;
const HEADER_MENU = '[data-testid="header-top-action-bar"] [data-testid="open-menu-button-web"]';
const ITEM_MENU = '[aria-label="Selected item details"] [data-testid="open-menu-button-web"]';
export const MENU_BUTTONS = `${HEADER_MENU}, ${ITEM_MENU}`;

type Place = { x: number; y: number; tail: number };
type Menu = Place & { kind: 'board' | 'item'; item?: BoardCard | undefined };

export const itemKeyOf = (b: HTMLElement) =>
  b.dataset.boardItem ?? b.closest('[id^="board-item-"]')?.id.slice('board-item-'.length);

function itemOf(b: HTMLElement, items: BoardCard[]): BoardCard | undefined {
  const key = itemKeyOf(b) ?? new URLSearchParams(window.location.search).get('item') ?? undefined;
  return items.find((i) => i.key === key) ?? items.find((i) => key?.endsWith(i.sku)) ?? items[0];
}

function placeUnder(b: HTMLElement): Place {
  const r = b.getBoundingClientRect();
  const right = Math.min(r.right + 16, document.documentElement.clientWidth - 12);
  const x = Math.max(12, Math.round(right - POPOVER_WIDTH));
  return {
    x: x + Math.round(window.scrollX),
    y: Math.round(r.bottom + window.scrollY),
    tail: tailAt(r.left + r.width / 2 - x, POPOVER_WIDTH),
  };
}

function useOpenOnHover(
  menu: Menu | null,
  button: RefObject<HTMLElement | null>,
  open: (b: HTMLElement) => void,
  close: () => void,
) {
  useEffect(() => {
    const onOver = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const t = e.target as Element;
      const under = t.closest?.<HTMLElement>(MENU_BUTTONS);
      const inMenu = !!t.closest?.('[data-board-popover]');
      const current = button.current;
      if (menu && !inMenu && under !== current) close();
      if (under && !(menu && under === current)) open(under);
    };
    const onLeave = () => {
      if (menu) close();
    };
    document.addEventListener('pointerover', onOver);
    document.documentElement.addEventListener('pointerleave', onLeave);
    return () => {
      document.removeEventListener('pointerover', onOver);
      document.documentElement.removeEventListener('pointerleave', onLeave);
    };
  }, [menu, button, open, close]);
}

export function useBoardMenu(items: BoardCard[]) {
  const [menu, setMenu] = useState<Menu | null>(null);
  const button = useRef<HTMLElement | null>(null);

  const closeMenu = useCallback(() => {
    button.current?.setAttribute('aria-expanded', 'false');
    setMenu(null);
  }, []);
  const openMenu = useCallback(
    (b: HTMLElement) => {
      const kind = b.matches(HEADER_MENU) ? 'board' : 'item';
      const item = kind === 'item' ? itemOf(b, items) : undefined;
      if (kind === 'item' && !item) return;
      if (button.current && button.current !== b) button.current.setAttribute('aria-expanded', 'false');
      button.current = b;
      b.setAttribute('aria-expanded', 'true');
      setMenu({ kind, item, ...placeUnder(b) });
    },
    [items],
  );
  useOpenOnHover(menu, button, openMenu, closeMenu);
  return { menu, openMenu, closeMenu };
}

type RowProps = { id: string; icon: IconName; label: string; onClick: () => void };

export function Row({ id, icon, label, onClick }: RowProps) {
  return (
    <button className="menu-row" type="button" id={id} onClick={onClick}>
      <Icon name={icon} />
      <span>{label}</span>
      <Icon name="chevronRight" />
    </button>
  );
}

export const goTo = (href: string) => {
  window.location.href = href;
};

function BoardRows({ onShare, onReport }: { onShare: () => void; onReport: () => void }) {
  return (
    <>
      <Row id="board-menu-popup-0" icon="plus" label="Follow" onClick={() => goTo(loginUrl())} />
      <Row id="board-menu-popup-1" icon="share" label="Share" onClick={onShare} />
      <Row id="board-menu-popup-2" icon="flag" label="Report a problem" onClick={onReport} />
    </>
  );
}

function ItemRows({ item, onReport }: { item: BoardCard; onReport: () => void }) {
  return (
    <>
      <Row
        id="board-item-menu-popup-similar-items"
        icon="similar"
        label="Similar items"
        onClick={() => goTo(`/reco-catalog/${item.sku}/`)}
      />
      <Row
        id="board-item-menu-popup-wishlist"
        icon="heart"
        label="Add to favourites"
        onClick={() => goTo(loginUrl())}
      />
      <Row id="board-item-menu-popup-add_to_board" icon="board" label="Add to board" onClick={() => goTo(loginUrl())} />
      <Row id="board-item-menu-popup-report" icon="flag" label="Report a problem" onClick={onReport} />
    </>
  );
}

export function BoardMenu({
  menu,
  onClose,
  onShare,
  onReport,
}: {
  menu: Menu;
  onClose: () => void;
  onShare: () => void;
  onReport: () => void;
}) {
  const report = () => {
    onClose();
    onReport();
  };
  const share = () => {
    onClose();
    onShare();
  };
  return (
    <BoardOptions at={menu} title={menu.kind === 'board' ? 'Board options' : 'More options'} onClose={onClose}>
      {menu.kind === 'board' ? (
        <BoardRows onShare={share} onReport={report} />
      ) : (
        menu.item && <ItemRows item={menu.item} onReport={report} />
      )}
    </BoardOptions>
  );
}

function BoardOptions({
  at,
  title,
  onClose,
  children,
}: {
  at: Place;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const away = (e: MouseEvent) => {
      const t = e.target as Element;
      if (ref.current?.contains(t) || t.closest?.(MENU_BUTTONS)) return;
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
        {/* biome-ignore lint/a11y/useSemanticElements: a fieldset never gets narrower than its content, which a div does. */}
        <div role="group" aria-label={title}>
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}
