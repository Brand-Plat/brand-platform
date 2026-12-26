'use client';

import { useEffect, useState } from 'react';
import { walletOf } from '@/components/checkout/payment-logos';
import Refused from '@/components/checkout/refused';
import StepAside from '@/components/checkout/step-aside';
import Voucher from '@/components/checkout/voucher';
import { choose, chosen } from '@/lib/client/checkout';
import { methodName, sumsOf } from '@/lib/client/orders';
import { useCheckout, useSession } from '@/lib/hooks/use-checkout';
import { CHECKOUT, doneHref } from '@/lib/utils/paths';
import Wallets from './wallets';

export default function CheckoutPayment() {
  const checkout = useCheckout();
  const placed = checkout?.placed ?? null;
  const { addresses, session, problem, read } = useSession(!!checkout && !placed);
  const [method, setMethod] = useState('TELEBIRR');
  useEffect(() => setMethod(walletOf(chosen().method)!.method), []);
  const homeless = addresses?.length === 0 && !problem;
  useEffect(() => {
    if (homeless) window.location.replace(CHECKOUT.address);
  }, [homeless]);
  if (!checkout || (!placed && !session && !problem))
    return <div className="confirm confirm--reading" aria-busy="true" />;

  if (placed)
    return (
      <div className="confirm">
        <div className="confirm__main">
          <h1 className="checkout-title">Payment method</h1>
          <section className="step-card">
            <h2>How you paid</h2>
            <p>
              <strong>{methodName(placed.payment.method)}</strong>
            </p>
            <p className="step-card__note">This order has been placed, so its payment can’t be changed here.</p>
          </section>
        </div>
        <StepAside sums={checkout.sums} say="Back to your order" go={doneHref(placed.orderId)} />
      </div>
    );

  const nothingToPay = session?.totals.total.amountMinor === 0;
  return (
    <div className="confirm">
      <div className="confirm__main">
        <h1 className="checkout-title">Payment method</h1>
        {problem && <Refused>{problem.message}</Refused>}
        {session && (
          <section className="step-card">
            <h2>{nothingToPay ? 'Your gift card covers it all' : 'How would you like to pay?'}</h2>
            {nothingToPay ? (
              <p>There’s nothing left to pay.</p>
            ) : (
              <Wallets
                methods={session.paymentMethods}
                chosen={method}
                onPick={(next) => {
                  setMethod(next);
                  choose({ method: next });
                }}
              />
            )}
          </section>
        )}
      </div>
      <StepAside
        sums={session ? sumsOf(session) : checkout.sums}
        say="Continue to confirm"
        go={problem ? null : CHECKOUT.confirm}
      >
        <Voucher id="payment-voucher-code" onChange={() => void read()} />
      </StepAside>
    </div>
  );
}
