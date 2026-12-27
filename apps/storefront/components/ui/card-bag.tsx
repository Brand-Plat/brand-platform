'use client';

import { type RefObject, useCallback, useRef, useState } from 'react';
import type { CardSizes } from '@/app/api/card-sizes/route';
import type { Product } from '@/components/home/types';
import BagIcon from '@/components/icons/bag-icon';
import { Icon } from '@/components/icons/icon';
import type { ProductSize } from '@/components/product/types';
import Price from '@/components/ui/price';
import SideDrawer, { DrawerHead } from '@/components/ui/side-drawer';
import { addToBag } from '@/lib/client/bag';
import { fetchCardSizes, unreachable } from '@/lib/client/card-sizes';
import { loginUrl } from '@/lib/client/login';
import { readReminder, writeReminder } from '@/lib/client/reminders';
import { signedInHere } from '@/lib/client/session';
import { showToast } from '@/lib/client/toast';
import { CART } from '@/lib/utils/paths';

const WIDTH = 504;

function SizeSheet({
  product,
  sizes,
  reminder,
  onPick,
}: {
  product: Product;
  sizes: ProductSize[] | undefined;
  reminder: string | null;
  onPick: (size: ProductSize) => void;
}) {
  return (
    <div className="size-sheet">
      <div className="size-sheet__item">
        <a href={product.href} tabIndex={-1}>
          <img draggable="false" alt={product.image.alt} src={product.image.small} />
        </a>
        <div>
          <h3 className="product-card__title">
            <strong>{product.brand}</strong>
            <span>{product.name}</span>
          </h3>
          <Price parts={product.price} />
          <a className="underlined" href={product.href}>
            View product
          </a>
        </div>
      </div>
      <ul className="size-rows" role="list" aria-label="Sizes">
        {sizes?.map((size) => {
          const on = reminder === size.sku;
          return (
            <li key={size.sku}>
              <button type="button" onClick={() => onPick(size)}>
                <strong>{size.label}</strong>
                {size.available ? (
                  <small>{size.note}</small>
                ) : (
                  <span className={on ? undefined : 'underlined'}>{on ? 'Reminder on' : 'Set a reminder'}</span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function BagButton({
  button,
  name,
  busy,
  onClick,
}: {
  button: RefObject<HTMLButtonElement | null>;
  name: string;
  busy: boolean;
  onClick: () => void;
}) {
  return (
    <div className="card-bag">
      <div className="bite">
        <button
          ref={button}
          className="round card-bag__button"
          type="button"
          aria-label={name}
          aria-busy={busy}
          onClick={onClick}
        >
          {busy ? <Icon name="spinner" className="icon--turning" title="One moment" /> : <BagIcon />}
        </button>
      </div>
    </div>
  );
}

function useSingleJob() {
  const [busy, setBusy] = useState(false);
  const working = useRef(false);
  const work = async (job: () => Promise<void>) => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    await job().finally(() => {
      working.current = false;
      setBusy(false);
    });
  };
  return { busy, work };
}

export default function CardBag({ product }: { product: Product }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<CardSizes | null>(null);
  const [reminder, setReminder] = useState<string | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const { busy, work } = useSingleJob();
  const titleId = `choose-size-${product.sku}`;
  const close = useCallback(() => setOpen(false), []);

  const add = async (size: ProductSize) => {
    const added = await addToBag({ href: product.href, size: size.label }, false);
    if (added) showToast('In your bag', { label: 'See bag', href: CART }, true);
  };
  const sizesOf = async () => {
    if (data) return data;
    const sizes = await fetchCardSizes(product.href);
    if (typeof sizes === 'object') setData(sizes);
    return sizes;
  };

  const choose = async () => {
    const sizes = await sizesOf();
    if (sizes === 'unreachable') return void showToast(unreachable(product.name));
    if (sizes === 'none') {
      window.location.href = product.href;
      return;
    }
    if (sizes.sizes.length === 1 && sizes.sizes[0]!.available) return add(sizes.sizes[0]!);
    setReminder(readReminder(sizes.path));
    setOpen(true);
  };

  const pick = (size: ProductSize) => {
    if (!data || !open) return;
    if (!size.available) {
      if (!signedInHere()) {
        window.location.href = loginUrl();
        return;
      }
      const next = reminder === size.sku ? null : size.sku;
      writeReminder(data.path, next);
      setReminder(next);
      setOpen(false);
      showToast(next ? 'Reminder on' : 'Reminder off', undefined, Boolean(next));
      return;
    }
    setOpen(false);
    void work(() => add(size));
  };

  return (
    <>
      <BagButton
        button={button}
        name={`Add ${product.brand} ${product.name} to bag`}
        busy={busy}
        onClick={() => void work(choose)}
      />
      <SideDrawer open={open} onClose={close} id="choose-size" labelledBy={titleId} width={WIDTH} returnFocus={button}>
        <DrawerHead id={titleId} title="Choose your size" onClose={close} />
        <SizeSheet product={product} sizes={data?.sizes} reminder={reminder} onPick={pick} />
      </SideDrawer>
    </>
  );
}
