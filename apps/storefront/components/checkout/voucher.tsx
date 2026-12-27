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

function useGiftCards(open: boolean, usedId: string | undefined) {
  const [cards, setCards] = useState<GiftCard[]>([]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: using another card changes what the cards have left.
  useEffect(() => {
    if (!open || !signedInHere()) return;
    api('listMyGiftCards').then(
      ({ items }) =>
        setCards(items.filter((c) => c.balance.amountMinor > 0 && ['CLAIMED', 'PARTIALLY_USED'].includes(c.status))),
      () => {},
    );
  }, [open, usedId]);
  return cards;
}

function CodeField({
  id,
  code,
  refused,
  held,
  onType,
}: {
  id: string;
  code: string;
  refused: string | null;
  held: boolean;
  onType: (code: string) => void;
}) {
  return (
    <>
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
          onChange={(e) => onType(e.target.value)}
        />
        <button type="submit" id="redeem-button" className="pill pill--small pill--plain" aria-disabled={held}>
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
    </>
  );
}

function GiftCards({
  cards,
  usedId,
  busy,
  onUse,
}: {
  cards: GiftCard[];
  usedId: string | undefined;
  busy: boolean;
  onUse: (card: GiftCard, on: boolean) => void;
}) {
  return (
    <ul className="voucher__cards">
      {cards.map((card) => {
        const used = usedId === card.giftCardId;
        return (
          <li key={card.giftCardId}>
            <span>
              <strong>{formatMoney(card.balance)}</strong> Gift card {card.maskedCode}
            </span>
            <button type="button" className="text-link" disabled={busy} onClick={() => onUse(card, !used)}>
              {used ? 'Don’t use' : 'Use'}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function UsedPromo({
  promo,
  busy,
  onRemove,
}: {
  promo: NonNullable<Cart['promo']>;
  busy: boolean;
  onRemove: () => void;
}) {
  return (
    <div className="voucher__used" data-promo={promo.code}>
      <p>
        {promo.explanationLines.map((line) => (
          <span key={line}>{line}</span>
        ))}
      </p>
      {promo.code && (
        <button type="button" className="text-link" disabled={busy} onClick={onRemove}>
          Remove
        </button>
      )}
    </div>
  );
}

/** "Vouchers and gift cards": a field for either kind of code, what is used on this bag, and the account's gift cards that have something left. */
export default function Voucher({ id, onChange }: { id: string; onChange?: () => void }) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [refused, setRefused] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cart, setCart] = useState<Cart | null>(null);
  const empty = !code.trim();
  const { promo, giftCard } = cart ?? {};

  useEffect(() => watchBag(() => setCart(cartNow())), []);
  const cards = useGiftCards(open, giftCard?.giftCardId);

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
        <CodeField
          id={id}
          code={code}
          refused={refused}
          held={empty || busy}
          onType={(typed) => {
            setCode(typed);
            setRefused(null);
          }}
        />
        {cards.length > 0 && (
          <GiftCards
            cards={cards}
            usedId={giftCard?.giftCardId}
            busy={busy}
            onUse={(card, on) => after(payWithGiftCard(card.giftCardId, on))}
          />
        )}
      </form>
      {promo && <UsedPromo promo={promo} busy={busy} onRemove={() => after(dropCode())} />}
    </div>
  );
}
