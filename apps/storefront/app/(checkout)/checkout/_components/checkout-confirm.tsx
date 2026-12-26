'use client';

import { api, isProblem } from '@repo/api-client';
import { useEffect, useState } from 'react';
import PhoneCode, { type Proof } from '@/components/auth/phone-code';
import OrderItem from '@/components/checkout/order-item';
import { walletOf } from '@/components/checkout/payment-logos';
import Refused from '@/components/checkout/refused';
import StepAside from '@/components/checkout/step-aside';
import { deliveryPrice } from '@/components/checkout/totals';
import Voucher from '@/components/checkout/voucher';
import { Icon } from '@/components/icons/icon';
import SiteDialog from '@/components/ui/site-dialog';
import { removeFromBag } from '@/lib/client/bag';
import { chosen, forgetChoices } from '@/lib/client/checkout';
import { arrivalOf, CITY, markPlaced, methodName, sumsOf } from '@/lib/client/orders';
import { useCheckout, useSession } from '@/lib/hooks/use-checkout';
import { windowOf } from '@/lib/utils/dates';
import { CHECKOUT, doneHref, POLICY } from '@/lib/utils/paths';

const REVIEW = ['CART_PRICE_CHANGED', 'CHECKOUT_REVIEW_REQUIRED', 'STOCK_INSUFFICIENT'];

export default function CheckoutConfirm() {
  const checkout = useCheckout();
  const placed = checkout?.placed ?? null;
  const { addresses, address, session, problem, window: time, read } = useSession(!!checkout && !placed);
  const [method, setMethod] = useState('TELEBIRR');
  const [refused, setRefused] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => setMethod(walletOf(chosen().method)!.method), []);
  const homeless = addresses?.length === 0 && !problem;
  useEffect(() => {
    if (homeless) window.location.replace(CHECKOUT.address);
  }, [homeless]);
  if (!checkout || (!placed && !session && !problem))
    return <div className="confirm confirm--reading" aria-busy="true" />;
  const { items, placing } = checkout;

  const buy = async () => {
    if (!session || placing.current) return;
    placing.current = true;
    setBusy(true);
    setRefused(null);
    try {
      const { orderId, payment } = await api('placeOrder', {
        body: {
          checkoutSessionId: session.checkoutSessionId,
          paymentMethod: method,
          reviewAcknowledged: true,
          policyVersionIds: session.policyVersionIds,
        },
      });
      markPlaced(orderId);
      forgetChoices();
      window.location.href = payment.redirectUrl ?? doneHref(orderId);
    } catch (error) {
      placing.current = false;
      setBusy(false);
      if (!isProblem(error)) return setRefused('Something went wrong. Try again.');
      if (error.code === 'RISK_STEP_UP_REQUIRED') return setAsking(true);
      setRefused(error.message);
      if (REVIEW.includes(error.code)) void read();
    }
  };

  const prove = async ({ challengeId, code }: Proof) => {
    if (!session) return null;
    try {
      await api('verifyStepUp', { body: { checkoutSessionId: session.checkoutSessionId, challengeId, code } });
      setAsking(false);
      void buy();
      return null;
    } catch (error) {
      return isProblem(error) ? error.message : 'Something went wrong. Try again.';
    }
  };

  const edit = (href: string, what: string) =>
    !placed && (
      <a className="step-card__edit text-link" href={href} aria-label={`Edit ${what}`}>
        Edit
      </a>
    );
  const sums = session ? sumsOf(session) : checkout.sums;
  const where = placed ? placed.address : address;
  const when = placed ? arrivalOf(placed) : time && windowOf(time.startsAt, time.endsAt);
  const free = !placed && session?.totals.total.amountMinor === 0;
  const pays = placed ? placed.payment.method : free ? 'GIFT_CARD' : method;
  return (
    <div className="confirm">
      <div className="confirm__main">
        <h1 className="checkout-title">Order summary</h1>
        {(refused ?? problem?.message) && <Refused>{refused ?? problem?.message}</Refused>}

        <section className="step-card">
          <h2>Expected delivery</h2>
          {when && (
            <p className="parcel">
              <Icon name="delivery" className="" />
              <span>
                <strong>{when}</strong>
                <small>Standard delivery</small>
              </span>
              <b>{deliveryPrice(sums.delivery)}</b>
            </p>
          )}
          <ul className="order-items">
            {items.map((item) => (
              <OrderItem key={item.sku} item={item}>
                {!placed && (
                  <button
                    type="button"
                    className="bag-item__remove"
                    aria-label="Remove item"
                    data-testid="article-actions-remove"
                    onClick={() => void removeFromBag(item).then(() => read())}
                  >
                    <Icon name="close" className="" />
                  </button>
                )}
              </OrderItem>
            ))}
          </ul>
        </section>

        <div className="step-cards">
          <section className="step-card">
            <h2>Delivery address</h2>
            {edit(CHECKOUT.address, 'delivery address')}
            {where && (
              <address>
                <span>{where.recipientName}</span>
                <span>{where.line1}</span>
                <span>{where.landmark}</span>
                <span>
                  {where.subCity}, {CITY}
                </span>
                <span>{where.contactPhoneMasked}</span>
              </address>
            )}
          </section>
          <section className="step-card">
            <h2>Payment method</h2>
            {edit(CHECKOUT.payment, 'payment method')}
            <p>
              <strong>{methodName(pays)}</strong>
            </p>
          </section>
        </div>
      </div>

      {placed ? (
        <StepAside sums={sums} say="Back to your order" go={doneHref(placed.orderId)} />
      ) : (
        <StepAside
          sums={sums}
          say={busy ? 'Placing your order' : free ? 'Place your order' : `Pay with ${methodName(method)}`}
          go={session && !busy ? buy : null}
        >
          <Voucher id="checkout-input-voucher-code" onChange={() => void read()} />
          <p className="summary__terms">
            {session && `Sold by ${session.seller.name}, ${session.seller.address}, TIN ${session.seller.tinMasked}. `}
            By paying you agree to our <a href={POLICY.terms}>Terms and Conditions</a>,{' '}
            <a href={POLICY.returns}>Return Policy</a> and <a href={POLICY.privacy}>Privacy Policy</a>.
          </p>
        </StepAside>
      )}
      <SiteDialog open={asking} onClose={() => setAsking(false)} label="Confirm it’s you" bodyClass="form-dialog">
        <PhoneCode
          purpose="STEP_UP"
          title="Confirm it’s you"
          say="This is a large order, so we’ll text a code to the number on your account."
          onCode={prove}
        />
      </SiteDialog>
    </div>
  );
}
