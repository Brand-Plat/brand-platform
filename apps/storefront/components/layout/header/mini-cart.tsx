'use client';

import { formatMoney } from '@repo/contracts/money';
import { useEffect, useRef, useState } from 'react';
import { Go } from '@/components/account/pieces';
import DeliveryBlocks from '@/components/checkout/delivery-blocks';
import { deliveryPrice } from '@/components/checkout/totals';
import BagIcon from '@/components/icons/bag-icon';
import { useSiteCopy } from '@/components/site/site-copy';
import Price from '@/components/ui/price';
import RoundButton from '@/components/ui/round-button';
import { type BagItem, bagTotals, freeDelivery, removeFromBag, restoreToBag, watchBag } from '@/lib/client/bag';
import { addFavourite } from '@/lib/client/favourites';
import { loginUrl } from '@/lib/client/login';
import { signedInHere } from '@/lib/client/session';
import { showToast } from '@/lib/client/toast';
import HeaderPop, { useHeaderPop } from './header-pop';
import IconCount, { withCount } from './icon-count';
import PopEmpty from './pop-empty';

const ADDED_MS = 4000;

type Row = { item: BagItem; gone: boolean };

function useBagRows({ open, set }: ReturnType<typeof useHeaderPop>) {
  const [rows, setRows] = useState<Row[]>([]);
  const takenOut = useRef(new Set<string>());

  useEffect(
    () =>
      watchBag((bag, added) => {
        setRows((before) => {
          const now: Row[] = bag.map((item) => ({ item, gone: false }));
          before.forEach(({ item }, at) => {
            if (takenOut.current.has(item.sku) && !bag.some((other) => other.sku === item.sku))
              now.splice(at, 0, { item, gone: true });
          });
          return now;
        });
        if (!added) return;
        set(true);
        set(false, ADDED_MS);
      }),
    [set],
  );
  useEffect(() => {
    if (!open) return;
    takenOut.current.clear();
    setRows((before) => before.filter((row) => !row.gone));
  }, [open]);

  function takeOut(item: BagItem) {
    takenOut.current.add(item.sku);
    void removeFromBag(item);
  }
  function putBack(item: BagItem) {
    takenOut.current.delete(item.sku);
    void restoreToBag(item);
  }

  return { rows, takeOut, putBack };
}

function BagFoot({ cartHref }: { cartHref: string }) {
  const { count, delivery, total } = bagTotals();
  const { left, done } = freeDelivery();
  return (
    <div className="mini-bag__foot">
      {left > 0 && count > 0 && (
        <div className="mini-bag__goal">
          <p>
            <strong>{formatMoney(left)}</strong> more and delivery is free
          </p>
          <DeliveryBlocks done={done} />
        </div>
      )}
      <dl>
        <div>
          <dt>Delivery</dt>
          <dd>{deliveryPrice(delivery)}</dd>
        </div>
        <div className="mini-bag__total">
          <dt>
            Total <small>VAT included</small>
          </dt>
          <dd>{total}</dd>
        </div>
      </dl>
      <Go href={cartHref}>Go to bag</Go>
    </div>
  );
}

/** The header's bag: the way to the bag page, with what is in the bag in a panel under it. The panel also opens when something is added. */
export default function MiniCart() {
  const copy = useSiteCopy().miniCart;
  const pop = useHeaderPop();
  const { rows, takeOut, putBack } = useBagRows(pop);
  const { count } = bagTotals();
  return (
    <HeaderPop
      pop={pop}
      id="mini-bag"
      href={copy.cartHref}
      label={withCount(copy.label, count)}
      title={copy.label}
      icon={
        <>
          <BagIcon full={count > 0} />
          <IconCount count={count} testId="shopping-bag-badge" />
        </>
      }
      width={364}
      testId="cart-link"
      className="mini-bag"
    >
      {rows.length === 0 ? (
        <PopEmpty icon="bag" lines={copy.emptyTitle} text={copy.emptyText} testId="empty-cart-state">
          <Go href={copy.cta.href}>{copy.cta.label}</Go>
        </PopEmpty>
      ) : (
        <>
          <div className="mini-bag__head">
            <h2 className="pop-title">{copy.label}</h2>
            <span>{count === 1 ? '1 item' : `${count} items`}</span>
          </div>
          <ul role="list" className="mini-bag__items" aria-label="Products" data-testid="mini-cart-product-list">
            {rows.map(({ item, gone }) => (
              <BagRow
                key={item.sku}
                item={item}
                gone={gone}
                onRemove={() => takeOut(item)}
                onUndo={() => putBack(item)}
              />
            ))}
          </ul>
          <BagFoot cartHref={copy.cartHref} />
        </>
      )}
    </HeaderPop>
  );
}

const pricesOf = ({ price, original, discount }: BagItem) => [
  { text: price, sale: original !== null, strike: false },
  ...(original ? [{ text: original, sale: false, strike: true }] : []),
  ...(discount ? [{ text: discount, sale: true, strike: false }] : []),
];

function BagRow({
  item,
  gone,
  onRemove,
  onUndo,
}: Row & {
  onRemove: () => void;
  onUndo: () => void;
}) {
  const undo = useRef<HTMLButtonElement>(null);
  const link = useRef<HTMLAnchorElement>(null);
  const wasGone = useRef(gone);
  useEffect(() => {
    if (gone === wasGone.current) return;
    wasGone.current = gone;
    (gone ? undo : link).current?.focus({ preventScroll: true });
  }, [gone]);

  function toFavourites() {
    if (!signedInHere()) {
      window.location.assign(loginUrl());
      return;
    }
    addFavourite(item.href);
    onRemove();
    showToast('Saved to your favourites', undefined, true);
  }

  return (
    <li>
      <div className="mini-bag__fold" data-folded={!gone || undefined} inert={!gone}>
        <div className="mini-bag__gone">
          <p id={`gone-${item.sku}`}>Taken out of your bag</p>
          <button ref={undo} type="button" className="pop-link" aria-describedby={`gone-${item.sku}`} onClick={onUndo}>
            Undo
          </button>
        </div>
      </div>
      <div className="mini-bag__fold" data-folded={gone || undefined} inert={gone}>
        <article className="mini-bag__item">
          {/* biome-ignore lint/a11y/useAnchorContent: a repeat for the mouse; the product's name beside it links to the same address. */}
          <a href={item.href} data-card-type="media" tabIndex={-1} aria-hidden="true">
            <img src={item.image} alt="" />
          </a>
          <div>
            <a href={item.href} ref={link}>
              <h3>
                <span>{item.brand}</span>
                <span>{item.name}</span>
              </h3>
            </a>
            <Price parts={pricesOf(item)} />
            <p className="mini-bag__facts">
              {[item.colour, `Size ${item.size}`, item.quantity > 1 && `Quantity ${item.quantity}`]
                .filter(Boolean)
                .join(', ')}
            </p>
            {!item.gift && (
              <button type="button" className="pop-link" onClick={toFavourites}>
                Move to favourites
              </button>
            )}
          </div>
          <RoundButton icon="close" label="Remove item" onClick={onRemove} />
        </article>
      </div>
    </li>
  );
}
