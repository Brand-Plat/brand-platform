'use client';

import { useApi } from '@repo/api-client/react';
import { formatMoney } from '@repo/contracts/money';
import { type FormEvent, useState } from 'react';
import { Go } from '@/components/account/pieces';
import { addGiftCard } from '@/lib/client/bag';
import { ethiopianNumber } from '@/lib/utils/phone';
import demo from '@/seed/gift-cards.json';

type Design = { image: string; alt: string; name: string | null };
const DESIGNS: Design[] = [
  ...(demo.designs as Design[]),
  { image: '/gift-card.svg', alt: 'A blue card with a light blue wave and a lime dot', name: 'Gift card' },
];

const LIMITS = { min: 50_000, max: 5_000_000, amounts: [100_000, 250_000, 500_000, 1_000_000], months: 60 };
const SANTIM = 100;
const MOST_LETTERS = 200;
const FEW = 5;
const at = (src: string, width: number) => `${src}?imwidth=${width}`;

function useLimits() {
  const values = useApi('getPublicConfig', {}).data?.values;
  if (!values) return LIMITS;
  const number = (key: string, or: number) => (typeof values[key] === 'number' ? values[key] : or);
  const amounts = values.GIFT_CARD_DENOMINATIONS_MINOR;
  return {
    min: number('GIFT_CARD_MIN_MINOR', LIMITS.min),
    max: number('GIFT_CARD_MAX_MINOR', LIMITS.max),
    amounts: Array.isArray(amounts) ? (amounts as number[]) : LIMITS.amounts,
    months: number('GIFT_CARD_VALIDITY_MONTHS', LIMITS.months),
  };
}

const lasts = (months: number) => (months % 12 ? `${months} months` : `${months / 12} years`);

function DesignPicker({ chosen, onChoose }: { chosen: number; onChoose: (design: number) => void }) {
  const [all, setAll] = useState(chosen >= FEW || DESIGNS.length <= FEW);
  return (
    <fieldset>
      <legend>Design</legend>
      <div className="gift-designs">
        {DESIGNS.slice(0, all ? undefined : FEW).map((d, i) => (
          <label key={d.image}>
            <input type="radio" name="design" checked={i === chosen} onChange={() => onChoose(i)} />
            <img src={at(d.image, 156)} alt={d.alt} />
          </label>
        ))}
        {!all && (
          <button type="button" aria-label={`Show ${DESIGNS.length - FEW} more designs`} onClick={() => setAll(true)}>
            +{DESIGNS.length - FEW}
          </button>
        )}
      </div>
    </fieldset>
  );
}

function AmountPicker({
  limits,
  amount,
  minor,
  wrong,
  onChange,
  onType,
}: {
  limits: ReturnType<typeof useLimits>;
  amount: string;
  minor: number;
  wrong: boolean;
  onChange: (amount: string) => void;
  onType: () => void;
}) {
  return (
    <fieldset>
      <legend>How much do you want to gift?</legend>
      <div className="gift-form__chips">
        {limits.amounts.map((a) => (
          <button
            key={a}
            type="button"
            className="filter-chip"
            aria-pressed={minor === a}
            onClick={() => onChange(String(a / SANTIM))}
          >
            {formatMoney(a)}
          </button>
        ))}
        <label className="gift-form__amount">
          <span className="brand-sr-only">Another amount in birr</span>
          <span aria-hidden="true">Br</span>
          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            value={amount}
            aria-invalid={wrong || undefined}
            onChange={(e) => {
              onChange(e.target.value.replace(/\D/g, ''));
              onType();
            }}
          />
        </label>
      </div>
      <p className="gift-form__hint">
        Valid for {lasts(limits.months)} and for everything in the shop except other gift cards.{' '}
        <a href="/faq/Vouchers/what-can-i-use-my-gift-card-for.html">What gift cards can buy</a>
      </p>
    </fieldset>
  );
}

function Recipient({ name, wrong, onType }: { name: string; wrong: boolean; onType: () => void }) {
  return (
    <fieldset>
      <legend>Who is it for?</legend>
      <p className="gift-form__hint gift-form__hint--first">
        We send the code by SMS as soon as your payment is confirmed.
      </p>
      <label className="gift-field">
        Their mobile number
        <input
          type="tel"
          name="recipient"
          inputMode="tel"
          autoComplete="off"
          placeholder="911 234 567"
          aria-invalid={wrong || undefined}
          onChange={onType}
        />
      </label>
      <label className="gift-field">
        Your message
        <textarea
          name="message"
          rows={4}
          maxLength={MOST_LETTERS}
          placeholder={`${name}! Don’t forget to sign your name.`}
        />
      </label>
    </fieldset>
  );
}

/** A digital gift card: choose its design, the amount, who it's for and what it says. It goes in the bag and is sent by SMS once paid. */
export default function GiftCardPage({ design }: { design: string }) {
  const limits = useLimits();
  const [chosen, setChosen] = useState(() =>
    Math.max(
      0,
      DESIGNS.findIndex((d) => d.image === design),
    ),
  );
  const [amount, setAmount] = useState('2500');
  const [note, setNote] = useState<{ field: 'amount' | 'phone'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const card = DESIGNS[chosen];
  const name = card!.name ?? 'Just For You';
  const minor = /^\d+$/.test(amount) ? Number(amount) * SANTIM : 0;
  const range = `${formatMoney(limits.min)} to ${formatMoney(limits.max)}`;

  const buy = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const phone = ethiopianNumber(String(form.get('recipient') ?? ''));
    if (minor < limits.min || minor > limits.max)
      return setNote({ field: 'amount', text: `Choose a whole amount from ${range}.` });
    if (!phone) return setNote({ field: 'phone', text: 'Enter an Ethiopian mobile number, like 911 234 567.' });
    setNote(null);
    setBusy(true);
    await addGiftCard(minor, phone, String(form.get('message') ?? '').trim());
    setBusy(false);
  };

  return (
    <main id="main-content" className="gift-page" tabIndex={-1}>
      <div className="gift-page__picture">
        <img src={at(card!.image, 1200)} alt={card!.alt || name} />
      </div>
      <form className="gift-form" onSubmit={buy} noValidate>
        <header>
          <h1>Digital gift card</h1>
          <p>{name}</p>
          <p className="gift-form__price">{range}</p>
        </header>
        <DesignPicker chosen={chosen} onChoose={setChosen} />
        <AmountPicker
          limits={limits}
          amount={amount}
          minor={minor}
          wrong={note?.field === 'amount'}
          onChange={setAmount}
          onType={() => setNote(null)}
        />
        <Recipient name={name} wrong={note?.field === 'phone'} onType={() => setNote(null)} />
        <Go type="submit" className="pill--key" disabled={busy}>
          Add to bag
        </Go>
        {note && (
          <p className="gift-form__note" role="alert">
            {note.text}
          </p>
        )}
        <p className="gift-form__hint">
          By placing your order, you agree that you have read and understood the{' '}
          <a href="/brand-terms/">Terms and Conditions</a>.
        </p>
      </form>
    </main>
  );
}
