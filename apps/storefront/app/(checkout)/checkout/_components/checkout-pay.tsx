'use client';

import { formatMoney } from '@repo/contracts/money';
import { useEffect, useState } from 'react';
import { PaymentLogo } from '@/components/checkout/payment-logos';
import Refused from '@/components/checkout/refused';
import ArrowRightIcon from '@/components/icons/arrow-right-icon';
import PillText from '@/components/ui/pill-text';
import { methodName } from '@/lib/client/orders';
import { doneHref } from '@/lib/utils/paths';

type Payment = { orderId: string; orderNo: string; method: string; amountMinor: number; status: string };
type Outcome = 'PAID' | 'UNPAID' | 'SILENT';
const LATER: { outcome: Outcome; say: string; line: string }[] = [
  { outcome: 'UNPAID', say: 'Refuse the payment', line: 'Not enough money, or a wrong PIN' },
  { outcome: 'SILENT', say: 'Give no answer', line: 'The wallet goes quiet, and we have to find out' },
];

function Wallet({
  payment,
  busy,
  onAnswer,
}: {
  payment: Payment;
  busy: boolean;
  onAnswer: (outcome: Outcome) => Promise<void>;
}) {
  return (
    <section className="wallet" data-wallet={payment.method}>
      <PaymentLogo method={payment.method} />
      <h1 className="display">{formatMoney(payment.amountMinor)}</h1>
      <p>
        Order {payment.orderNo} with {methodName(payment.method)}. This page stands in for the wallet, so no money
        moves.
      </p>
      <button
        type="button"
        className="pill pill--key pill--wide"
        data-outcome="PAID"
        disabled={busy}
        onClick={() => onAnswer('PAID')}
      >
        <PillText>{busy ? 'One moment' : 'Pay now'}</PillText>
        <span className="pill__arrow">
          <ArrowRightIcon className="" />
        </span>
      </button>
      <ul className="wallet__others">
        {LATER.map(({ outcome, say, line }) => (
          <li key={outcome}>
            <button
              type="button"
              className="text-link"
              data-outcome={outcome}
              disabled={busy}
              onClick={() => onAnswer(outcome)}
            >
              {say}
            </button>
            <span>{line}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function CheckoutPay({ intentId }: { intentId: string }) {
  const [payment, setPayment] = useState<Payment | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const url = `/api/demo/payments/${encodeURIComponent(intentId)}`;

  useEffect(() => {
    fetch(url)
      .then(async (r) => (r.ok ? setPayment((await r.json()) as Payment) : setProblem('We don’t know this payment.')))
      .catch(() => setProblem('We can’t reach the wallet. Try again.'));
  }, [url]);

  const answer = async (outcome: Outcome) => {
    if (!payment || busy) return;
    setBusy(true);
    setProblem(null);
    try {
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ outcome }),
      });
      if (r.ok) {
        window.location.href = doneHref(payment.orderId);
        return;
      }
      setProblem(((await r.json()) as { detail?: string }).detail ?? 'Something went wrong. Try again.');
    } catch {
      setProblem('We can’t reach the wallet. Try again.');
    }
    setBusy(false);
  };

  if (!payment && !problem) return <div className="confirm confirm--reading" aria-busy="true" />;
  return (
    <div className="wallet-page">
      {payment && <Wallet payment={payment} busy={busy} onAnswer={answer} />}
      {problem && (
        <Refused
          action={
            <a className="text-link" href="/myaccount/orders/">
              Your orders
            </a>
          }
        >
          {problem}
        </Refused>
      )}
    </div>
  );
}
