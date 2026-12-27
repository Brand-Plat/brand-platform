'use client';

import { type ReactNode, type RefObject, useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { BoardCard } from '@/components/board/board-items';
import { goTo, MenuRow } from '@/components/board/menu-row';
import BubbleTail, { tailAt } from '@/components/ui/bubble-tail';
import { loginUrl } from '@/lib/client/login';
import { focusFirst } from '@/lib/utils/focus-first';
import { similarItemsHref } from '@/lib/utils/paths';

const POPOVER_WIDTH = 320;
const MENU_BUTTONS = '[data-opens="board-menu"], [data-opens="item-menu"]';

type Place = { x: number; y: number; tail: number };
type About = { kind: 'board' } | { kind: 'item'; item: BoardCard };
export type Menu = Place & About & { presses: number };

function aboutOf(b: HTMLElement, items: BoardCard[]): About | null {
  if (b.dataset.opens === 'board-menu') return { kind: 'board' };
  const item = items.find((i) => i.key === b.dataset.boardItem);
  return item ? { kind: 'item', item } : null;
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
  const onOver = useEffectEvent((e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    const t = e.target as Element;
    const under = t.closest?.<HTMLElement>(MENU_BUTTONS);
    const inMenu = !!t.closest?.('[data-board-popover]');
    const current = button.current;
    if (menu && !inMenu && under !== current) close();
    if (under && !(menu && under === current)) open(under);
  });
  const onLeave = useEffectEvent(() => {
    if (menu) close();
  });

  useEffect(() => {
    const over = (e: PointerEvent) => onOver(e);
    const leave = () => onLeave();
    document.addEventListener('pointerover', over);
    document.documentElement.addEventListener('pointerleave', leave);
    return () => {
      document.removeEventListener('pointerover', over);
      document.documentElement.removeEventListener('pointerleave', leave);
    };
  }, []);
}

export function useBoardMenu(items: BoardCard[], selected: string | null) {
  const [menu, setMenu] = useState<Menu | null>(null);
  const button = useRef<HTMLElement | null>(null);
  const popover = useRef<HTMLDivElement>(null);

  const closeMenu = useCallback(() => {
    if (popover.current?.contains(document.activeElement)) focusFirst(button.current);
    setMenu(null);
  }, []);
  useEffect(() => {
    if (menu?.kind === 'item' && menu.item.key !== selected) closeMenu();
  }, [menu, selected, closeMenu]);
  const open = (b: HTMLElement, pressed: boolean) => {
    const about = aboutOf(b, items);
    if (!about) return;
    button.current = b;
    setMenu({ ...about, ...placeUnder(b), presses: pressed ? (menu?.presses ?? 0) + 1 : 0 });
  };
  useOpenOnHover(menu, button, (b) => open(b, false), closeMenu);
  return { menu, popover, openMenu: (b: HTMLElement) => open(b, true), closeMenu };
}

function BoardRows({ onShare, onReport }: { onShare: () => void; onReport: () => void }) {
  return (
    <>
      <MenuRow id="board-menu-popup-0" icon="plus" label="Follow" onClick={() => goTo(loginUrl())} />
      <MenuRow id="board-menu-popup-1" icon="share" label="Share" onClick={onShare} />
      <MenuRow id="board-menu-popup-2" icon="flag" label="Report a problem" onClick={onReport} />
    </>
  );
}

function ItemRows({ item, onReport }: { item: BoardCard; onReport: () => void }) {
  return (
    <>
      <MenuRow
        id="board-item-menu-popup-similar-items"
        icon="similar"
        label="Similar items"
        onClick={() => goTo(similarItemsHref(item.sku))}
      />
      <MenuRow
        id="board-item-menu-popup-wishlist"
        icon="heart"
        label="Add to favourites"
        onClick={() => goTo(loginUrl())}
      />
      <MenuRow
        id="board-item-menu-popup-add_to_board"
        icon="board"
        label="Add to board"
        onClick={() => goTo(loginUrl())}
      />
      <MenuRow id="board-item-menu-popup-report" icon="flag" label="Report a problem" onClick={onReport} />
    </>
  );
}

type BoardMenuProps = {
  menu: Menu;
  popover: RefObject<HTMLDivElement | null>;
  onClose: () => void;
  onShare: () => void;
  onReport: () => void;
};

export function BoardMenu({ menu, popover, onClose, onShare, onReport }: BoardMenuProps) {
  const report = () => {
    onClose();
    onReport();
  };
  const share = () => {
    onClose();
    onShare();
  };
  return (
    <BoardOptions
      at={menu}
      popover={popover}
      presses={menu.presses}
      title={menu.kind === 'board' ? 'Board options' : 'More options'}
      onClose={onClose}
    >
      {menu.kind === 'board' ? (
        <BoardRows onShare={share} onReport={report} />
      ) : (
        <ItemRows item={menu.item} onReport={report} />
      )}
    </BoardOptions>
  );
}

function leavesWithTab(box: HTMLElement | null, back: boolean) {
  const rows = [...(box?.querySelectorAll('button') ?? [])];
  const at = document.activeElement;
  return back ? at === box || at === rows[0] : at === rows.at(-1);
}

type BoardOptionsProps = Pick<BoardMenuProps, 'popover' | 'onClose'> & {
  at: Place;
  presses: number;
  title: string;
  children: ReactNode;
};

function BoardOptions({ at, popover, presses, title, onClose, children }: BoardOptionsProps) {
  useEffect(() => {
    if (presses) focusFirst(popover.current);
  }, [presses, popover]);

  useEffect(() => {
    const away = (e: PointerEvent) => {
      const t = e.target as Element;
      if (popover.current?.contains(t) || t.closest?.(MENU_BUTTONS)) return;
      onClose();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key !== 'Tab' || !leavesWithTab(popover.current, e.shiftKey)) return;
      e.preventDefault();
      onClose();
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', key);
    };
  }, [onClose, popover]);

  return createPortal(
    <div
      ref={popover}
      role="dialog"
      aria-label={title}
      data-board-popover=""
      tabIndex={-1}
      className="board-menu"
      style={{ width: POPOVER_WIDTH, transform: `translate(${at.x}px, ${at.y}px)` }}
    >
      <div className="pop">
        <BubbleTail x={at.tail} />
        <h2>{title}</h2>
        {children}
      </div>
    </div>,
    document.body,
  );
}
