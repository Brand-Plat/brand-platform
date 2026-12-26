'use client';

import { api, isProblem } from '@repo/api-client';
import { useCallback, useEffect, useRef, useState } from 'react';
import OrderItem from '@/components/checkout/order-item';
import OrderTicket from '@/components/checkout/order-ticket';
import { WALLETS, walletOf } from '@/components/checkout/payment-logos';
import Refused from '@/components/checkout/refused';
import Totals from '@/components/checkout/totals';
import ArrowRightIcon from '@/components/icons/arrow-right-icon';
import Confetti from '@/components/scenes/confetti/confetti';
import PillText from '@/components/ui/pill-text';
import { arrivalOf, itemsOf, methodName, type Order, placeOf, sumsOf, takePlaced } from '@/lib/client/orders';
import { signInAgain } from '@/lib/hooks/use-checkout';
import { doneHref } from '@/lib/utils/paths';
import Wallets from './wallets';

type View = 'paid' | 'waiting' | 'unknown' | 'refused' | 'over';

function viewOf({ status, payment }: Order): View {
  if (status !== 'PENDING_PAYMENT') return ['CANCELLED', 'EXPIRED'].includes(status) ? 'over' : 'paid';
  if (payment.status === 'UNKNOWN') return 'unknown';
  return ['FAILED', 'REQUIRES_ACTION'].includes(payment.status) ? 'refused' : 'waiting';
}

const WORDS: Record<View, { title: string; line: string }> = {
  paid: { title: 'Thank you for your order!', line: 'We’ll send you an SMS when it’s on its way.' },
  waiting: { title: 'Checking your payment', line: 'Your wallet is answering. This page changes by itself.' },
  unknown: {
    title: 'Still checking your payment',
    line: 'Your wallet hasn’t answered yet. Your items are held for an hour, so please don’t pay again. We’ll send you an SMS as soon as we know.',
  },
  refused: {
    title: 'Your payment didn’t go through',
    line: 'Nothing was taken from your wallet. Your items are held while you try again.',
  },
  over: { title: 'This order has ended', line: 'It was cancelled or not paid in time, so nothing will be sent.' },
};

function Retry({ order }: { order: Order }) {
  const [method, setMethod] = useState(walletOf(order.payment.method)!.method);
  const [refused, setRefused] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const pay = async () => {
    if (!order.payment.intentId || busy) return;
    setBusy(true);
    try {
      const { redirectUrl } = await api('retryPayment', {
        params: { intentId: order.payment.intentId },
        body: { method },
      });
      window.location.href = redirectUrl ?? doneHref(order.orderId);
    } catch (error) {
      setBusy(false);
      setRefused(isProblem(error) ? error.message : 'Something went wrong. Try again.');
    }
  };
  return (
    <section className="step-card" data-retry="">
      <h2>Try again</h2>
      <Wallets
        methods={WALLETS.map(({ method: m, name }) => ({ method: m, name, available: true, walletLimit: null }))}
        chosen={method}
        onPick={setMethod}
      />
      {refused && <Refused>{refused}</Refused>}
      <button type="button" className="pill pill--key done__retry" disabled={busy} onClick={pay}>
        <PillText>{`Pay with ${methodName(method)}`}</PillText>
        <span className="pill__arrow">
          <ArrowRightIcon className="" />
        </span>
      </button>
    </section>
  );
}

export default function CheckoutDone() {
  const [order, setOrder] = useState<Order | null | undefined>();
  const [fresh, setFresh] = useState(false);
  const orderId = useRef('');

  const read = useCallback(async () => {
    try {
      const answer = await api('getMyOrder', { params: { orderId: orderId.current } });
      setOrder(answer);
      if (viewOf(answer) === 'paid' && takePlaced(answer.orderId)) setFresh(true);
    } catch (error) {
      if (isProblem(error) && error.status === 401) return signInAgain();
      setOrder((before) => (isProblem(error) && error.status === 0 && before ? before : null));
    }
  }, []);
  useEffect(() => {
    orderId.current = new URLSearchParams(window.location.search).get('order') ?? '';
    void read();
  }, [read]);

  const view = order ? viewOf(order) : null;
  useEffect(() => {
    if (view !== 'waiting' && view !== 'unknown') return;
    const timer = window.setInterval(() => void read(), view === 'waiting' ? 2000 : 10_000);
    return () => window.clearInterval(timer);
  }, [view, read]);

  if (order === undefined) return <div className="confirm confirm--reading" aria-busy="true" />;
  const words = view ? WORDS[view] : { title: 'Order not found', line: 'We couldn’t find this order in your account.' };
  const arrival = order && arrivalOf(order);
  return (
    <div className="done" data-view={view ?? 'none'}>
      <div className="sky-panel bitten">
        <div className="sky-panel__words" aria-live="polite">
          <h1 className="display">{words.title}</h1>
          <p>{words.line}</p>
          <div className="sky-panel__ways">
            <a className="pill pill--glass" href="/">
              <PillText>Continue shopping</PillText>
            </a>
          </div>
        </div>
        {order && view === 'paid' && <OrderTicket order={order} />}
        {view === 'paid' && fresh && <Confetti />}
        <div className="bite bite--left">
          <a
            className="pill pill--key"
            href={order ? `/myaccount/orders/?order=${order.orderId}` : '/myaccount/orders/'}
          >
            <PillText>{order ? 'View your order' : 'View your orders'}</PillText>
            <span className="pill__arrow">
              <ArrowRightIcon className="" />
            </span>
          </a>
        </div>
      </div>

      {order && (
        <div className="done__facts">
          {view === 'refused' && <Retry order={order} />}
          <section className="step-card">
            <h2>What you ordered</h2>
            <ul className="order-items">
              {itemsOf(order).map((item) => (
                <OrderItem key={item.sku} item={item} />
              ))}
            </ul>
          </section>
          {arrival && (
            <section className="step-card">
              <h2>Expected delivery</h2>
              <div className="done__delivery">
                <p>
                  <strong>{arrival}</strong>
                  Standard delivery
                </p>
                <address>
                  <strong>{order.address.recipientName}</strong>
                  {placeOf(order.address)}
                </address>
              </div>
            </section>
          )}
          <section className="summary">
            <Totals
              sums={sumsOf(order)}
              title={view === 'paid' ? `Paid with ${methodName(order.payment.method)}` : 'Not paid yet'}
            />
          </section>
        </div>
      )}
    </div>
  );
}
