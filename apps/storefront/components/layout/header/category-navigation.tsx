'use client';

import { type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import Chevron from '@/components/icons/chevron-down-icon';
import { Icon } from '@/components/icons/icon';
import SoftLink, { isSoft } from '@/components/ui/soft-link';
import { keyed } from '@/lib/utils/keyed';
import type { Category } from './menu-types';

const MENU_ID = 'category-menu';
const STEP = 200;

function CategoryLinks({ category }: { category: Category }) {
  return (
    <div className="category-menu__columns">
      {keyed(category.columns, (column) => column.title ?? '').map(({ key, item: column }) => (
        <section key={key} data-untitled={!column.title || undefined}>
          {column.title && <h2>{column.title}</h2>}
          <ul role="list" aria-label={column.title || undefined}>
            {column.links.map((link) => (
              <li key={link.href + link.name}>
                <SoftLink soft={isSoft(link)} href={link.href}>
                  {link.icon && <Icon name={link.icon} />}
                  <span>{link.name}</span>
                </SoftLink>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {category.promos.map((promo) => (
        <SoftLink key={promo.src} soft={isSoft(promo)} href={promo.href} className="category-menu__promo">
          <img src={promo.src} alt="" draggable={false} />
          <span>{promo.name} →</span>
        </SoftLink>
      ))}
    </div>
  );
}

function useMoreAt() {
  const row = useRef<HTMLElement>(null);
  const [more, setMore] = useState({ left: false, right: false });
  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const look = () => {
      const left = el.scrollLeft > 1;
      const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
      setMore((was) => (was.left === left && was.right === right ? was : { left, right }));
    };
    look();
    const size = new ResizeObserver(look);
    size.observe(el);
    if (el.firstElementChild) size.observe(el.firstElementChild);
    el.addEventListener('scroll', look, { passive: true });
    return () => {
      size.disconnect();
      el.removeEventListener('scroll', look);
    };
  }, []);
  return { row, more };
}

function useOpenCategory(box: RefObject<HTMLDivElement | null>) {
  const [open, setOpen] = useState<Category | null>(null);
  const [drawn, setDrawn] = useState<Category | null>(null);
  const [settled, setSettled] = useState(false);

  const show = useCallback((category: Category | null) => {
    if (category) setDrawn(category);
    else setSettled(false);
    setOpen(category);
  }, []);
  const isOpen = open !== null;
  useEffect(() => {
    if (!isOpen) return;
    const onPress = (e: PointerEvent) => !box.current?.contains(e.target as Node) && show(null);
    document.addEventListener('pointerdown', onPress);
    return () => document.removeEventListener('pointerdown', onPress);
  }, [box, isOpen, show]);

  return { open, isOpen, drawn, settled, setSettled, show };
}

function MoreArrow({ to, row }: { to: 'left' | 'right'; row: RefObject<HTMLElement | null> }) {
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-label={`Show more categories ${to}`}
      onClick={() => row.current?.scrollBy({ left: to === 'left' ? -STEP : STEP, behavior: 'smooth' })}
    >
      <Icon name={to === 'left' ? 'chevronLeft' : 'chevronRight'} />
    </button>
  );
}

function CategoryItem({
  category,
  isOpen,
  onShow,
  opener,
  menu,
}: {
  category: Category;
  isOpen: boolean;
  onShow: (category: Category | null) => void;
  opener: RefObject<HTMLButtonElement | null>;
  menu: RefObject<HTMLDivElement | null>;
}) {
  return (
    <li onPointerEnter={(e) => e.pointerType === 'mouse' && onShow(category)}>
      <SoftLink
        soft={isSoft(category)}
        href={category.href}
        onTouchEnd={(e) => {
          if (isOpen || !e.cancelable) return;
          e.preventDefault();
          onShow(category);
        }}
      >
        {category.name}
      </SoftLink>
      <button
        type="button"
        aria-label={`${category.name}, Menu`}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls={MENU_ID}
        onClick={(e) => {
          opener.current = e.currentTarget;
          onShow(isOpen ? null : category);
        }}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowDown' || !isOpen) return;
          e.preventDefault();
          menu.current?.querySelector('a')?.focus();
        }}
      >
        <Chevron up={isOpen} />
      </button>
    </li>
  );
}

/**
 * The shop's categories in a row, each with a menu that slides down over the
 * whole header while a mouse is on it (hero-nav.css). A finger opens it with a
 * first tap and follows the link with a second. For keyboards a button follows
 * each link, seen only while it has the focus.
 */
export default function CategoryNavigation({ categories }: { categories: Category[] }) {
  const { row, more } = useMoreAt();
  const menu = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const { open, isOpen, drawn, settled, setSettled, show } = useOpenCategory(box);

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a wrapper, not a control; it hears what the mouse and the keyboard do to the links and buttons in it.
    <div
      ref={box}
      className="categories"
      onPointerLeave={(e) => e.pointerType === 'mouse' && show(null)}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) show(null);
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !isOpen) return;
        opener.current?.focus();
        show(null);
      }}
    >
      <div className="categories__row">
        {more.left && <MoreArrow to="left" row={row} />}
        <nav ref={row} aria-label="Main">
          <ul role="list">
            {categories.map((category) => (
              <CategoryItem
                key={category.name}
                category={category}
                isOpen={open === category}
                onShow={show}
                opener={opener}
                menu={menu}
              />
            ))}
          </ul>
        </nav>
        {more.right && <MoreArrow to="right" row={row} />}
      </div>
      <div
        ref={menu}
        id={MENU_ID}
        role="dialog"
        aria-label={drawn?.name}
        className="category-menu"
        data-open={isOpen || undefined}
        data-settled={(isOpen && settled) || undefined}
        inert={!isOpen}
        onTransitionEnd={(e) => {
          if (e.target === e.currentTarget && isOpen) setSettled(true);
        }}
      >
        {drawn && <CategoryLinks category={drawn} />}
      </div>
    </div>
  );
}
