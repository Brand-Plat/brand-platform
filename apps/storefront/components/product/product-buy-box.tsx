'use client';

import { type RefObject, useEffect, useId, useRef, useState } from 'react';
import ChevronDownIcon from '@/components/icons/chevron-down-icon';
import HeartIcon from '@/components/icons/heart-icon';
import { Icon } from '@/components/icons/icon';
import type { ProductSize } from '@/components/product/types';
import { addToBag } from '@/lib/client/bag';
import { loginUrl } from '@/lib/client/login';
import { readReminder, writeReminder } from '@/lib/client/reminders';
import { signedInHere } from '@/lib/client/session';
import { showToast } from '@/lib/client/toast';
import { useClickAway } from '@/lib/hooks/use-click-away';

function useReminder() {
  const [reminder, setReminder] = useState<string | null>(null);
  useEffect(() => setReminder(readReminder(window.location.pathname)), []);
  const toggle = (size: ProductSize) => {
    if (!signedInHere()) {
      window.location.href = loginUrl();
      return;
    }
    const next = reminder === size.sku ? null : size.sku;
    writeReminder(window.location.pathname, next);
    setReminder(next);
    if (next) showToast('Reminder on', undefined, true);
    else showToast('Reminder off');
  };
  return { isOn: (size: ProductSize) => size.sku === reminder, toggle };
}

function FixedSize({ size, soldOut = false }: { size: ProductSize; soldOut?: boolean }) {
  return (
    <div className={`size-field${soldOut ? ' size-field--off' : ''}`}>
      <span className="size-field__label">Size</span>
      <p className="size-field__box">
        <strong>{size.label}</strong>
        {size.note && <span>({size.note})</span>}
      </p>
    </div>
  );
}

function SoldOut({ size }: { size: ProductSize }) {
  const reminder = useReminder();
  return (
    <div className="buy">
      <h2 className="product-title">Out of stock</h2>
      <p className="buy__note">Set a reminder to keep an eye on this size.</p>
      <FixedSize size={size} soldOut />
      <button className="wide-button buy__button" type="button" onClick={() => reminder.toggle(size)}>
        <Icon name="bell" size="m" />
        {reminder.isOn(size) ? `Reminder on (${size.label})` : 'Set a reminder'}
      </button>
    </div>
  );
}

function GoneSize({ size, reminded, onRemind }: { size: ProductSize; reminded: boolean; onRemind: () => void }) {
  return (
    <li className="size-list__gone">
      <strong>{size.label}</strong>
      <button
        type="button"
        className="underlined"
        aria-label={reminded ? `Reminder on (${size.label})` : `Out of stock. Set a reminder ${size.label}`}
        onClick={onRemind}
      >
        {reminded ? 'Reminder on' : 'Set a reminder'}
      </button>
    </li>
  );
}

type SizeListProps = {
  list: RefObject<HTMLUListElement | null>;
  sizes: ProductSize[];
  chosen: ProductSize | null;
  isReminded: (size: ProductSize) => boolean;
  onChoose: (size: ProductSize) => void;
  onRemind: (size: ProductSize) => void;
};

function SizeList({ list, id, sizes, chosen, isReminded, onChoose, onRemind }: SizeListProps & { id: string }) {
  return (
    <ul ref={list} id={id} tabIndex={-1} className="size-rows size-list" role="list" aria-label="Sizes">
      {sizes.map((size) =>
        size.available ? (
          <li key={size.sku}>
            <button type="button" aria-pressed={size === chosen} onClick={() => onChoose(size)}>
              <strong>{size.label}</strong>
              {size.note && <small>{size.note}</small>}
            </button>
          </li>
        ) : (
          <GoneSize key={size.sku} size={size} reminded={isReminded(size)} onRemind={() => onRemind(size)} />
        ),
      )}
    </ul>
  );
}

function SizeField({
  open,
  trigger,
  onToggle,
  ...list
}: SizeListProps & { open: boolean; trigger: RefObject<HTMLButtonElement | null>; onToggle: () => void }) {
  const id = useId();
  const { chosen } = list;
  return (
    <div className="size-field">
      <span id={`${id}-label`} className="size-field__label">
        Size
      </span>
      <button
        ref={trigger}
        id={`${id}-value`}
        type="button"
        className="size-field__box"
        aria-labelledby={`${id}-label ${id}-value`}
        aria-expanded={open}
        aria-controls={`${id}-list`}
        onClick={onToggle}
      >
        {chosen ? <strong>{chosen.label}</strong> : <span>Choose your size</span>}
        <ChevronDownIcon up={open} />
      </button>
      {open && <SizeList id={`${id}-list`} {...list} />}
    </div>
  );
}

function BuyRow({ adding, onAdd }: { adding: boolean; onAdd: () => void }) {
  return (
    <div className="buy__row">
      <button
        className="wide-button buy__button"
        type="button"
        aria-label="Add to bag"
        aria-busy={adding}
        onClick={onAdd}
      >
        {adding ? <Icon name="spinner" size="m" className="icon--turning" /> : 'Add to bag'}
      </button>
      <button className="buy__heart" type="button" aria-label="Add to favourites">
        <HeartIcon />
      </button>
    </div>
  );
}

function InStock({ sizes, href }: { sizes: ProductSize[]; href: string }) {
  const single = sizes.length === 1 ? sizes[0]! : null;
  const [chosen, setChosen] = useState(single);
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const addNext = useRef(false);
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const reminder = useReminder();

  const close = () => {
    if (list.current?.contains(document.activeElement)) trigger.current?.focus();
    setOpen(false);
  };
  useClickAway(box, open, close);
  useEffect(() => {
    if (open) list.current?.focus();
  }, [open]);

  const show = (thenAdd: boolean) => {
    addNext.current = thenAdd;
    setOpen(true);
  };
  const add = async (size: ProductSize) => {
    if (adding) return;
    setAdding(true);
    await addToBag({ href, size: size.label });
    setAdding(false);
  };
  const choose = (size: ProductSize) => {
    setChosen(size);
    close();
    if (addNext.current) void add(size);
  };

  return (
    <div className="buy" ref={box}>
      {single ? (
        <FixedSize size={single} />
      ) : (
        <SizeField
          open={open}
          chosen={chosen}
          trigger={trigger}
          onToggle={() => (open ? close() : show(false))}
          list={list}
          sizes={sizes}
          isReminded={reminder.isOn}
          onChoose={choose}
          onRemind={(size) => {
            close();
            reminder.toggle(size);
          }}
        />
      )}
      <BuyRow adding={adding} onAdd={() => (chosen ? void add(chosen) : show(true))} />
    </div>
  );
}

/** `href`: the product's page, "/<slug>.html". */
export default function ProductBuyBox({ sizes, href }: { sizes: ProductSize[]; href: string }) {
  const [first] = sizes;
  if (first && sizes.every((size) => !size.available)) return <SoldOut size={first} />;
  return <InStock sizes={sizes} href={href} />;
}
