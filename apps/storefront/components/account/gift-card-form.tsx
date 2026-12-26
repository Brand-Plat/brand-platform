'use client';

import { useAction } from '@repo/api-client/react';
import { formatMoney } from '@repo/contracts/money';
import { type FormEvent, useState } from 'react';
import { Icon } from '@/components/icons/icon';
import PillText from '@/components/ui/pill-text';
import { showToast } from '@/lib/client/toast';
import { useMine } from '@/lib/hooks/use-mine';
import { longDayOf } from '@/lib/utils/dates';
import { Go, Nothing, Trouble } from './pieces';

const LENGTH = 12;
const STATUS: Record<string, string> = { EXPIRED: 'Expired', VOIDED: 'Cancelled', USED: 'Used up' };

/** Adds a gift card by its code, and lists the account's gift cards with what is left on each. */
export default function GiftCardForm() {
  const { data, problem, refresh } = useMine('listMyGiftCards');
  const redeem = useAction('redeemGiftCard');
  const [error, setError] = useState<string | null>(null);
  const add = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const code = String(new FormData(form).get('code') ?? '')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
    if (code.length !== LENGTH) return setError(`A gift card code has ${LENGTH} letters and numbers.`);
    setError(null);
    const added = await redeem.run({ body: { code } });
    if (!added) return;
    form.reset();
    showToast(`Gift card added: ${formatMoney(added.balance)} to spend`, undefined, true);
  };
  const wrong = error ?? redeem.problem?.message;
  return (
    <>
      <form className="gift-card" onSubmit={add} noValidate>
        <label htmlFor="gift-card-code">Your gift card code</label>
        <div>
          <input
            id="gift-card-code"
            name="code"
            type="text"
            autoComplete="off"
            autoCapitalize="characters"
            aria-invalid={!!wrong}
            aria-describedby="gift-card-hint"
            onChange={() => (setError(null), redeem.clear())}
          />
          <button type="submit" className="pill" disabled={redeem.busy}>
            <PillText>Add Gift Card</PillText>
            <span className="pill__arrow">
              <Icon name="plus" className="" />
            </span>
          </button>
        </div>
        <p id="gift-card-hint" className={wrong ? 'is-error' : undefined} role={wrong ? 'alert' : undefined}>
          {wrong ?? 'It’s in the SMS your gift card came with, and has 12 letters and numbers.'}
        </p>
      </form>
      {!data ? (
        problem ? (
          <Trouble problem={problem} again={refresh} />
        ) : (
          <div className="account__reading" />
        )
      ) : data.items.length ? (
        <ul className="account-cards" role="list">
          {data.items.map((card) => (
            <li key={card.giftCardId} className="account-card account-card--gift" data-gift-card={card.maskedCode}>
              <h2>{formatMoney(card.balance)}</h2>
              <p>
                <span>{STATUS[card.status] ?? `Left of ${formatMoney(card.initial)}`}</span>
                <span>Card {card.maskedCode}</span>
              </p>
              <p className="account-card__note">Use it until {longDayOf(card.expiresAt)}</p>
            </li>
          ))}
        </ul>
      ) : (
        <Nothing
          first="No gift cards"
          second="right now"
          action={
            <Go href="/giftvouchers/" className="pill--key">
              Shop Gift Cards
            </Go>
          }
        >
          A gift card you add shows up here with its balance.
        </Nothing>
      )}
    </>
  );
}
