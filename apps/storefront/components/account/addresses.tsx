'use client';

import { useAction } from '@repo/api-client/react';
import { useState } from 'react';
import { Icon } from '@/components/icons/icon';
import PillText from '@/components/ui/pill-text';
import { CITY } from '@/lib/client/orders';
import { showToast } from '@/lib/client/toast';
import { useMine } from '@/lib/hooks/use-mine';
import AddressDialog, { type Address } from './address-dialog';
import Ask from './ask';
import { Go, Trouble } from './pieces';

/** The account's addresses, and a card to add one. */
export default function Addresses() {
  const { data, problem, refresh } = useMine('listAddresses');
  const [editing, setEditing] = useState<{ open: boolean; address: Address | null }>({ open: false, address: null });
  const [removing, setRemoving] = useState<Address | null>(null);
  const remove = useAction('deleteAddress');
  if (!data) return problem ? <Trouble problem={problem} again={refresh} /> : <div className="account__reading" />;
  return (
    <>
      <ul className="account-cards" role="list">
        {data.items.map((a) => (
          <li key={a.addressId} className="account-card bitten" data-address={a.addressId}>
            <h2>{a.label || a.recipientName}</h2>
            <p>
              {[a.label && a.recipientName, a.line1, a.landmark, `${a.subCity}, ${CITY}`, a.contactPhoneMasked]
                .filter(Boolean)
                .map((line) => (
                  <span key={line}>{line}</span>
                ))}
            </p>
            {a.isDefault && <p className="account-card__note">Your parcels go here unless you say otherwise</p>}
            <button
              type="button"
              className="account-card__x"
              aria-label={`Delete the address for ${a.label || a.recipientName}`}
              onClick={() => setRemoving(a)}
            >
              <Icon name="close" className="" />
            </button>
            <div className="bite">
              <Go
                aria-label={`Edit the address for ${a.label || a.recipientName}`}
                onClick={() => setEditing({ open: true, address: a })}
              >
                Edit
              </Go>
            </div>
          </li>
        ))}
        <li className="account-card account-card--add bitten">
          <h2>{data.items.length ? 'Somewhere else?' : 'Where do you live?'}</h2>
          <p>Home, work or a friend’s: add every place you’d like your parcels to go.</p>
          <div className="bite">
            <button
              type="button"
              id="add-address-button"
              className="pill pill--key"
              onClick={() => setEditing({ open: true, address: null })}
            >
              <PillText>Add address</PillText>
              <span className="pill__arrow">
                <Icon name="plus" className="" />
              </span>
            </button>
          </div>
        </li>
      </ul>
      <AddressDialog
        open={editing.open}
        address={editing.address}
        onClose={() => setEditing((e) => ({ ...e, open: false }))}
      />
      {removing && (
        <Ask
          title="Delete this address?"
          say={`${removing.recipientName}, ${removing.line1}. Orders already on their way there still arrive.`}
          label="Delete address"
          busy={remove.busy}
          problem={remove.problem?.message}
          onClose={() => setRemoving(null)}
          onYes={async () => {
            if (!(await remove.run({ params: { addressId: removing.addressId } }))) return;
            setRemoving(null);
            showToast('Address deleted', undefined, true);
          }}
        />
      )}
    </>
  );
}
