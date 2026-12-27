'use client';

import { formatMoney } from '@repo/contracts/money';
import { useEffect, useRef, useState } from 'react';
import CampaignNote from '@/components/checkout/campaign-note';
import CheckoutBar from '@/components/checkout/checkout-bar';
import DeliveryBlocks from '@/components/checkout/delivery-blocks';
import PaymentLogos from '@/components/checkout/payment-logos';
import PictureWall, { type WallProduct } from '@/components/checkout/picture-wall';
import Price from '@/components/checkout/price';
import Totals from '@/components/checkout/totals';
import Voucher from '@/components/checkout/voucher';
import ArrowRightIcon from '@/components/icons/arrow-right-icon';
import { Icon } from '@/components/icons/icon';
import InfoIcon from '@/components/icons/info-icon';
import PillText from '@/components/ui/pill-text';
import {
  type BagItem,
  bagFailed,
  bagTotals,
  freeDelivery,
  readAgain,
  removeFromBag,
  restoreToBag,
  setQuantity,
  watchBag,
} from '@/lib/client/bag';
import { addFavourite } from '@/lib/client/favourites';
import { loginUrl } from '@/lib/client/login';
import { signedInHere } from '@/lib/client/session';
import { showToast } from '@/lib/client/toast';
import { firstDelivery } from '@/lib/utils/dates';
import { CHECKOUT } from '@/lib/utils/paths';

const LOGIN = `/login?target=${encodeURIComponent(CHECKOUT.address)}`;

function Item({ item, onRemove, onFavourite }: { item: BagItem; onRemove: () => void; onFavourite: () => void }) {
  return (
    <li className="bag-item" data-simple-sku={item.sku}>
      {/* biome-ignore lint/a11y/useAnchorContent: a second link for the pointer only; the item's name beside it is a link to the same page */}
      <a className="bag-item__picture" href={item.href} tabIndex={-1} aria-hidden="true">
        <img src={item.image} alt="" />
      </a>
      <div className="bag-item__words">
        <h3>
          <a href={item.href}>
            <span className="bag-item__brand">{item.brand}</span>
            <span className="bag-item__name">{item.name}</span>
          </a>
        </h3>
        <p className="bag-item__facts">
          {item.colour && <span>Colour: {item.colour}</span>}
          <span>Size: {item.size}</span>
        </p>
        <Price item={item} />
        {item.most < item.quantity && (
          <p className="bag-item__gone">{item.most ? `Only ${item.most} left` : 'Sold out since you added it'}</p>
        )}
      </div>
      <button
        type="button"
        className="bag-item__remove"
        aria-label="Remove item"
        data-testid="article-actions-remove"
        onClick={onRemove}
      >
        <Icon name="close" className="" />
      </button>
      {!item.gift && (
        <div className="bag-item__actions">
          <span className="bag-select">
            <select
              id={`quantity-${item.sku}`}
              aria-label="quantity-selection"
              value={item.quantity}
              onChange={(e) => void setQuantity(item.sku, Number(e.target.value))}
            >
              {Array.from({ length: Math.max(item.most, item.quantity) }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            <Icon name="chevronDown" className="" />
          </span>
          <button type="button" className="bag-item__save" onClick={onFavourite}>
            <Icon name="heart" className="" />
            Move to favourites
          </button>
        </div>
      )}
    </li>
  );
}

function AlmostThere({ from }: { from: string }) {
  const { left, done } = freeDelivery();
  if (left <= 0) return null;
  return (
    <div className="almost-there" role="status">
      <p>
        <strong>So close!</strong> Add {formatMoney(left)} more and delivery is free.
      </p>
      <DeliveryBlocks done={done} />
      <p className="almost-there__rule">Delivery is free for orders from {from}.</p>
    </div>
  );
}

function EmptyBag({ wall, home, signedIn }: { wall: WallProduct[]; home: string; signedIn: boolean }) {
  return (
    <div className="sky-panel sky-panel--wall bitten" data-id="empty-cart">
      <div className="sky-panel__words">
        <h1 className="display" data-id="empty-cart-title">
          <span>Plenty of room</span> <span>in here</span>
        </h1>
        <p>
          {signedIn ? 'Find something you love' : 'Sign in to see what you saved,'}
          <br />
          {signedIn ? 'and it will wait for you here.' : 'or find something new.'}
        </p>
        {!signedIn && (
          <div className="sky-panel__ways">
            <a className="pill pill--glass" href="/login?target=%2Fcart%2F" data-id="login-button">
              <PillText>Sign in</PillText>
            </a>
          </div>
        )}
      </div>
      <PictureWall products={wall} />
      <div className="bite bite--left">
        <a className="pill pill--key" href={home} data-id="get-inspired-button">
          <PillText>See what’s new</PillText>
          <span className="pill__arrow">
            <ArrowRightIcon className="" />
          </span>
        </a>
      </div>
    </div>
  );
}

function BagUnreachable() {
  return (
    <div className="bag bag--empty" data-testid="cart-layout">
      <div className="sky-panel bitten">
        <div className="sky-panel__words">
          <h1 className="display">We can’t reach your bag</h1>
          <p>Nothing in it is lost. Check your connection and try again.</p>
        </div>
        <div className="bite bite--left">
          <button type="button" className="pill pill--key" onClick={() => void readAgain()}>
            <PillText>Try again</PillText>
            <span className="pill__arrow">
              <ArrowRightIcon className="" />
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

function useBagTitle(items: BagItem[] | null) {
  useEffect(() => {
    if (!items) return;
    const { count } = bagTotals();
    const title = count ? `Your bag (${count} item${count === 1 ? '' : 's'})` : 'Your bag';
    document.title = title;
    const keep = new MutationObserver(() => {
      if (document.title !== title) document.title = title;
    });
    keep.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => keep.disconnect();
  }, [items]);
}

function useItemChanges() {
  const notice = useRef<(() => void) | null>(null);
  useEffect(() => () => notice.current?.(), []);

  const tell = (...said: Parameters<typeof showToast>) => {
    notice.current?.();
    notice.current = showToast(...said);
  };
  const remove = async (item: BagItem) => {
    if (!(await removeFromBag(item))) return;
    if (item.gift) return tell('Removed from your bag');
    tell('Removed from your bag', {
      label: 'Undo',
      onClick: async () => {
        if (await restoreToBag(item)) tell('Back in your bag', undefined, true);
      },
    });
  };
  const favourite = async (item: BagItem) => {
    if (!signedInHere()) {
      window.location.href = loginUrl();
      return;
    }
    addFavourite(new URL(item.href, window.location.href).pathname);
    await removeFromBag(item);
    tell('Saved to your favourites', undefined, true);
  };
  return { remove, favourite };
}

export default function Bag({ wall, home }: { wall: WallProduct[]; home: string }) {
  const [items, setItems] = useState<BagItem[] | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const summary = useRef<HTMLElement>(null);

  useEffect(() => {
    setSignedIn(signedInHere());
    return watchBag((bag) => setItems(bag));
  }, []);
  const { remove, favourite } = useItemChanges();
  useBagTitle(items);

  if (!items) return <div className="bag bag--reading" data-testid="cart-layout" aria-busy="true" />;
  if (bagFailed()) return <BagUnreachable />;
  if (!items.length)
    return (
      <div className="bag bag--empty" data-testid="cart-layout">
        <EmptyBag wall={wall} home={home} signedIn={signedIn} />
      </div>
    );

  const sums = bagTotals();
  const checkout = signedIn ? CHECKOUT.address : LOGIN;
  return (
    <div className="bag" data-testid="cart-layout">
      <div className="bag__main">
        <h1 className="checkout-title">
          Your bag ({sums.count} item{sums.count === 1 ? '' : 's'})
        </h1>
        <p className="parcel" data-id="delivery-group">
          <Icon name="delivery" className="" />
          <span>
            Delivered by Brand, from <strong>{firstDelivery()}</strong>
          </span>
        </p>
        <ul className="bag-items">
          {items.map((item) => (
            <Item
              key={item.sku}
              item={item}
              onRemove={() => void remove(item)}
              onFavourite={() => void favourite(item)}
            />
          ))}
        </ul>
        <p className="quiet-note">
          <InfoIcon className="" />
          Items placed in this bag are not reserved.
        </p>
      </div>

      <aside className="summary" aria-label="Your order" data-id="totals-tile" ref={summary}>
        {sums.freeFrom && <AlmostThere from={sums.freeFrom} />}
        <CampaignNote />
        <Totals sums={sums} />
        <a className="pill pill--key pill--wide" href={checkout} data-id="proceed-to-checkout-button">
          <PillText>Go to checkout</PillText>
          <span className="pill__arrow">
            <ArrowRightIcon className="" />
          </span>
        </a>
        <Voucher id="cart-redeem-voucher-input" />
        <PaymentLogos />
      </aside>

      <CheckoutBar total={sums.total} until={summary}>
        <a className="pill pill--key" href={checkout} data-id="proceed-to-checkout-button-sticky">
          <PillText>Go to checkout</PillText>
          <span className="pill__arrow">
            <ArrowRightIcon className="" />
          </span>
        </a>
      </CheckoutBar>
    </div>
  );
}
