'use client';

import { api, type Item } from '@repo/api-client';
import { formatMoney } from '@repo/contracts/money';
import { type FormEvent, useEffect, useState } from 'react';
import { Icon } from '@/components/icons/icon';
import InfoIcon from '@/components/icons/info-icon';
import PillText from '@/components/ui/pill-text';
import { applyCode, type Cart, cartNow, dropCode, payWithGiftCard, watchBag } from '@/lib/client/bag';
import { signedInHere } from '@/lib/client/session';

type GiftCard = Item<'listMyGiftCards'>;

/** "Vouchers and gift cards": a field for either kind of code, what is used on this bag, and the account's gift cards that have something left. */
export default function Voucher({ id, onChange }: { id: string; onChange?: () => void }) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [refused, setRefused] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cart, setCart] = useState<Cart | null>(null);
  const [cards, setCards] = useState<GiftCard[]>([]);
  const empty = !code.trim();
  const { promo, giftCard } = cart ?? {};

  useEffect(() => watchBag(() => setCart(cartNow())), []);
  useEffect(() => {
    if (!open || !signedInHere()) return;
    api('listMyGiftCards').then(
      ({ items }) =>
        setCards(items.filter((c) => c.balance.amountMinor > 0 && ['CLAIMED', 'PARTIALLY_USED'].includes(c.status))),
      () => {},
    );
  }, [open, giftCard?.giftCardId]);

  const after = async (work: Promise<unknown>) => {
    setBusy(true);
    await work;
    setBusy(false);
    onChange?.();
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (empty || busy) return;
    void after(
      applyCode(code).then((problem) => {
        setRefused(problem);
        if (!problem) setCode('');
      }),
    );
  };

  return (
    <div className="voucher" id="voucher-accordion">
      <h3>
        <button type="button" aria-expanded={open} aria-controls={`${id}-panel`} onClick={() => setOpen(!open)}>
          Vouchers and gift cards
          <Icon name={open ? 'chevronUp' : 'chevronDown'} className="" />
        </button>
      </h3>
      <form id={`${id}-panel`} className="voucher__panel" hidden={!open} noValidate data-voucher="" onSubmit={submit}>
        <label htmlFor={id}>Enter your code</label>
        <div className="voucher__field">
          <input
            id={id}
            type="text"
            autoComplete="off"
            autoCapitalize="characters"
            value={code}
            aria-invalid={refused ? true : undefined}
            aria-describedby={`${id}-note`}
            onChange={(e) => {
              setCode(e.target.value);
              setRefused(null);
            }}
          />
          <button
            type="submit"
            id="redeem-button"
            className="pill pill--small pill--plain"
            aria-disabled={empty || busy}
          >
            <PillText>Apply</PillText>
          </button>
        </div>
        <p id={`${id}-note`} className="voucher__note" role="status">
          {refused ?? (
            <>
              <InfoIcon className="" />
              Gift cards pay for fashion, not for other gift cards
            </>
          )}
        </p>
        {cards.length > 0 && (
          <ul className="voucher__cards">
            {cards.map((card) => {
              const used = giftCard?.giftCardId === card.giftCardId;
              return (
                <li key={card.giftCardId}>
                  <span>
                    <strong>{formatMoney(card.balance)}</strong> Gift card {card.maskedCode}
                  </span>
                  <button
                    type="button"
                    className="text-link"
                    disabled={busy}
                    onClick={() => after(payWithGiftCard(card.giftCardId, !used))}
                  >
                    {used ? 'Don’t use' : 'Use'}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </form>
      {promo && (
        <div className="voucher__used" data-promo={promo.code}>
          <p>
            {promo.explanationLines.map((line) => (
              <span key={line}>{line}</span>
            ))}
          </p>
          {promo.code && (
            <button type="button" className="text-link" disabled={busy} onClick={() => after(dropCode())}>
              Remove
            </button>
          )}
        </div>
      )}
    </div>
  );
}
