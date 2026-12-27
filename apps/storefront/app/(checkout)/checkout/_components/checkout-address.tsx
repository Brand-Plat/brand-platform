'use client';

import { useState } from 'react';
import AddressDialog, { type Address } from '@/components/account/address-dialog';
import Refused from '@/components/checkout/refused';
import StepAside from '@/components/checkout/step-aside';
import type { Sums } from '@/lib/client/bag';
import type { Window } from '@/lib/client/checkout';
import { arrivalOf, type Order, placeOf, sumsOf } from '@/lib/client/orders';
import { useCheckout, useSession } from '@/lib/hooks/use-checkout';
import { dayOf, hoursOf } from '@/lib/utils/dates';
import { CHECKOUT, doneHref } from '@/lib/utils/paths';

const same = (a: Window | null, b: Window) => a?.startsAt === b.startsAt && a.endsAt === b.endsAt;

function Times({
  windows,
  chosen,
  onPick,
}: {
  windows: Window[];
  chosen: Window | null;
  onPick: (window: Window) => void;
}) {
  const days = [...new Set(windows.map((w) => dayOf(w.startsAt)))];
  const [day, setDay] = useState<string | null>(null);
  const shown = day ?? (chosen ? dayOf(chosen.startsAt) : days[0]);
  return (
    <>
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset is never narrower than what is in it, so the row of days would no longer scroll sideways */}
      <div className="times" role="group" aria-label="Day">
        {days.map((name) => (
          <button
            key={name}
            type="button"
            className="filter-chip"
            aria-pressed={name === shown}
            onClick={() => setDay(name)}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="choices choices--row">
        {windows
          .filter((w) => dayOf(w.startsAt) === shown)
          .map((w) => (
            <label className="delivery-choice" key={w.startsAt}>
              <input
                type="radio"
                name="window"
                checked={same(chosen, w)}
                onChange={() => onPick({ startsAt: w.startsAt, endsAt: w.endsAt })}
              />
              <span>
                <strong>{hoursOf(w.startsAt, w.endsAt)}</strong>
              </span>
            </label>
          ))}
      </div>
    </>
  );
}

function PlacedAddress({ placed, sums }: { placed: Order; sums: Sums }) {
  return (
    <div className="confirm">
      <div className="confirm__main">
        <h1 className="checkout-title">Delivery address</h1>
        <section className="step-card">
          <h2>Where this order goes</h2>
          <p>
            <strong>{placed.address.recipientName}</strong>
            <br />
            {placeOf(placed.address)}
          </p>
          {arrivalOf(placed) && <p>{arrivalOf(placed)}</p>}
          <p className="step-card__note">This order has been placed, so its address can’t be changed here.</p>
        </section>
      </div>
      <StepAside sums={sums} say="Back to your order" go={doneHref(placed.orderId)} />
    </div>
  );
}

function AddressChoices({
  addresses,
  chosen,
  onPick,
  onEdit,
}: {
  addresses: Address[];
  chosen: Address | null;
  onPick: (addressId: string) => void;
  onEdit: (address: Address) => void;
}) {
  return (
    <div className="choices">
      {addresses.map((a) => (
        <div className="delivery-choice" key={a.addressId}>
          <label>
            <input
              type="radio"
              name="address"
              checked={a.addressId === chosen?.addressId}
              onChange={() => onPick(a.addressId)}
            />
            <span>
              <strong>
                {a.recipientName}
                {a.label && ` · ${a.label}`}
              </strong>
              {placeOf(a)}
            </span>
          </label>
          <button
            type="button"
            className="text-link"
            aria-label={`Edit the address for ${a.label || a.recipientName}`}
            onClick={() => onEdit(a)}
          >
            Edit
          </button>
        </div>
      ))}
    </div>
  );
}

export default function CheckoutAddress() {
  const checkout = useCheckout();
  const placed = checkout?.placed ?? null;
  const {
    addresses,
    address,
    session,
    problem,
    window: time,
    pickAddress,
    pickWindow,
    read,
  } = useSession(!!checkout && !placed);
  const [editing, setEditing] = useState<{ open: boolean; address: Address | null }>({ open: false, address: null });
  if (!checkout || (!placed && !addresses)) return <div className="confirm confirm--reading" aria-busy="true" />;

  if (placed) return <PlacedAddress placed={placed} sums={checkout.sums} />;

  const edit = (which: Address | null) => setEditing({ open: true, address: which });
  return (
    <div className="confirm">
      <div className="confirm__main">
        <h1 className="checkout-title">Delivery</h1>
        <section className="step-card">
          <h2>Where should we deliver?</h2>
          {!!addresses?.length && (
            <button type="button" className="step-card__edit text-link" onClick={() => edit(null)}>
              Add address
            </button>
          )}
          {addresses?.length ? (
            <AddressChoices addresses={addresses} chosen={address} onPick={pickAddress} onEdit={edit} />
          ) : (
            <p>You haven’t saved an address yet. Add one, with a landmark the courier can find.</p>
          )}
        </section>
        {problem && <Refused>{problem.message}</Refused>}
        {session && session.lines.length > 0 && (
          <section className="step-card">
            <h2>When should it arrive?</h2>
            <Times windows={session.delivery.windows} chosen={time} onPick={pickWindow} />
          </section>
        )}
      </div>
      <StepAside
        sums={session ? { ...sumsOf(session), freeFrom: checkout.sums.freeFrom } : checkout.sums}
        say={addresses?.length ? 'Continue to payment' : 'Add an address'}
        go={addresses?.length ? (problem ? null : CHECKOUT.payment) : () => edit(null)}
      />
      <AddressDialog
        open={editing.open}
        address={editing.address}
        onClose={() => setEditing((e) => ({ ...e, open: false }))}
        onSaved={({ addressId }) => void read(addressId)}
      />
    </div>
  );
}
