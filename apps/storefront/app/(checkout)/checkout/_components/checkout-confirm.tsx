'use client';

import { api, type Item, isProblem } from '@repo/api-client';
import { type RefObject, useEffect, useState } from 'react';
import PhoneCode, { type Proof } from '@/components/auth/phone-code';
import OrderItem from '@/components/checkout/order-item';
import { walletOf } from '@/components/checkout/payment-logos';
import Refused from '@/components/checkout/refused';
import StepAside from '@/components/checkout/step-aside';
import { deliveryPrice } from '@/components/checkout/totals';
import Voucher from '@/components/checkout/voucher';
import { Icon } from '@/components/icons/icon';
import SiteDialog from '@/components/ui/site-dialog';
import { type BagItem, removeFromBag, type Sums } from '@/lib/client/bag';
import { chosen, forgetChoices, type Session } from '@/lib/client/checkout';
import { arrivalOf, CITY, markPlaced, methodName, type Order, sumsOf } from '@/lib/client/orders';
import { useCheckout, useSession } from '@/lib/hooks/use-checkout';
import { windowOf } from '@/lib/utils/dates';
import { CHECKOUT, doneHref, POLICY } from '@/lib/utils/paths';

const REVIEW = ['CART_PRICE_CHANGED', 'CHECKOUT_REVIEW_REQUIRED', 'STOCK_INSUFFICIENT'];

type Opened = ReturnType<typeof useSession>;
type Placing = {
  session: Session | null;
  method: string;
  placing: RefObject<boolean> | undefined;
  read: () => Promise<void>;
};

function usePlacing({ session, method, placing, read }: Placing) {
  const [refused, setRefused] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);

  const buy = async () => {
    if (!session || !placing || placing.current) return;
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

  return { refused, asking, setAsking, busy, buy, prove };
}

function Parcel({
  items,
  when,
  delivery,
  onRemove,
}: {
  items: BagItem[];
  when: string | null;
  delivery: string | null;
  onRemove: ((item: BagItem) => void) | null;
}) {
  return (
    <section className="step-card">
      <h2>Expected delivery</h2>
      {when && (
        <p className="parcel">
          <Icon name="delivery" className="" />
          <span>
            <strong>{when}</strong>
            <small>Standard delivery</small>
          </span>
          <b>{deliveryPrice(delivery)}</b>
        </p>
      )}
      <ul className="order-items">
        {items.map((item) => (
          <OrderItem key={item.sku} item={item}>
            {onRemove && (
              <button
                type="button"
                className="bag-item__remove"
                aria-label="Remove item"
                data-testid="article-actions-remove"
                onClick={() => onRemove(item)}
              >
                <Icon name="close" className="" />
              </button>
            )}
          </OrderItem>
        ))}
      </ul>
    </section>
  );
}

function Edit({ href, what }: { href: string; what: string }) {
  return (
    <a className="step-card__edit text-link" href={href} aria-label={`Edit ${what}`}>
      Edit
    </a>
  );
}

function Destination({ address }: { address: Order['address'] | Item<'listAddresses'> }) {
  return (
    <address>
      <span>{address.recipientName}</span>
      <span>{address.line1}</span>
      <span>{address.landmark}</span>
      <span>
        {address.subCity}, {CITY}
      </span>
      <span>{address.contactPhoneMasked}</span>
    </address>
  );
}

function Arrangements({
  address,
  method,
  fixed,
}: {
  address: Order['address'] | Item<'listAddresses'> | null;
  method: string;
  fixed: boolean;
}) {
  return (
    <div className="step-cards">
      <section className="step-card">
        <h2>Delivery address</h2>
        {!fixed && <Edit href={CHECKOUT.address} what="delivery address" />}
        {address && <Destination address={address} />}
      </section>
      <section className="step-card">
        <h2>Payment method</h2>
        {!fixed && <Edit href={CHECKOUT.payment} what="payment method" />}
        <p>
          <strong>{methodName(method)}</strong>
        </p>
      </section>
    </div>
  );
}

function Terms({ seller }: { seller: Session['seller'] | undefined }) {
  return (
    <p className="summary__terms">
      {seller && `Sold by ${seller.name}, ${seller.address}, TIN ${seller.tinMasked}. `}
      By paying you agree to our <a href={POLICY.terms}>Terms and Conditions</a>,{' '}
      <a href={POLICY.returns}>Return Policy</a> and <a href={POLICY.privacy}>Privacy Policy</a>.
    </p>
  );
}

function PayAside({
  sums,
  seller,
  say,
  onPay,
  onVoucher,
}: {
  sums: Sums;
  seller: Session['seller'] | undefined;
  say: string;
  onPay: (() => void) | null;
  onVoucher: () => void;
}) {
  return (
    <StepAside sums={sums} say={say} go={onPay}>
      <Voucher id="checkout-input-voucher-code" onChange={onVoucher} />
      <Terms seller={seller} />
    </StepAside>
  );
}

function useAddressNeeded(addresses: Opened['addresses'], problem: Opened['problem']) {
  const homeless = addresses?.length === 0 && !problem;
  useEffect(() => {
    if (homeless) window.location.replace(CHECKOUT.address);
  }, [homeless]);
}

function summaryOf(
  { placed, sums }: { placed: Order | null; sums: Sums },
  { session, address, window: time }: Pick<Opened, 'session' | 'address' | 'window'>,
  method: string,
) {
  if (placed)
    return {
      sums,
      where: placed.address,
      when: arrivalOf(placed),
      free: false,
      pays: placed.payment.method,
    };
  const free = session?.totals.total.amountMinor === 0;
  return {
    sums: session ? sumsOf(session) : sums,
    where: address,
    when: time && windowOf(time.startsAt, time.endsAt),
    free,
    pays: free ? 'GIFT_CARD' : method,
  };
}

export default function CheckoutConfirm() {
  const checkout = useCheckout();
  const placed = checkout?.placed ?? null;
  const opened = useSession(!!checkout && !placed);
  const { addresses, session, problem, read } = opened;
  const [method, setMethod] = useState('TELEBIRR');
  const { refused, asking, setAsking, busy, buy, prove } = usePlacing({
    session,
    method,
    placing: checkout?.placing,
    read,
  });
  useEffect(() => setMethod(walletOf(chosen().method)!.method), []);
  useAddressNeeded(addresses, problem);
  if (!checkout || (!placed && !session && !problem))
    return <div className="confirm confirm--reading" aria-busy="true" />;

  const { sums, where, when, free, pays } = summaryOf(checkout, opened, method);
  const payLabel = free ? 'Place your order' : `Pay with ${methodName(method)}`;
  const told = refused ?? problem?.message;
  return (
    <div className="confirm">
      <div className="confirm__main">
        <h1 className="checkout-title">Order summary</h1>
        {told && <Refused>{told}</Refused>}

        <Parcel
          items={checkout.items}
          when={when}
          delivery={sums.delivery}
          onRemove={placed ? null : (item) => void removeFromBag(item).then(() => read())}
        />

        <Arrangements address={where} method={pays} fixed={!!placed} />
      </div>

      {placed ? (
        <StepAside sums={sums} say="Back to your order" go={doneHref(placed.orderId)} />
      ) : (
        <PayAside
          sums={sums}
          seller={session?.seller}
          say={busy ? 'Placing your order' : payLabel}
          onPay={session && !busy ? buy : null}
          onVoucher={() => void read()}
        />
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
