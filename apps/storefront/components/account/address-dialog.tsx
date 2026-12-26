'use client';

import type { Answer, Item } from '@repo/api-client';
import { useAction } from '@repo/api-client/react';
import { type FormEvent, useState } from 'react';
import Field, { FieldError } from '@/components/auth/field';
import { Icon } from '@/components/icons/icon';
import TickIcon from '@/components/icons/tick-icon';
import PillText from '@/components/ui/pill-text';
import SiteDialog from '@/components/ui/site-dialog';
import { showToast } from '@/lib/client/toast';
import { ethiopianNumber } from '@/lib/utils/phone';
import { middleOf, type Pin, SUB_CITIES } from '@/lib/utils/places';

export type Address = Item<'listAddresses'>;
type Saved = Answer<'createAddress'>;
type Errors = Partial<Record<'recipientName' | 'contactPhone' | 'line1' | 'landmark' | 'subCity' | 'form', string>>;

function check(values: Record<string, string>, phone: string | null, saved: boolean): Errors {
  const errors: Errors = {};
  if (values.recipientName!.length < 2) errors.recipientName = 'Enter who the parcel is for';
  if (!phone && !(saved && !values.contactPhone))
    errors.contactPhone = 'Enter an Ethiopian mobile number, like 0911 234 567';
  if (values.line1!.length < 3) errors.line1 = 'Enter the street, building and house number';
  if (values.landmark!.length < 3) errors.landmark = 'Enter something nearby the courier can find';
  if (!values.subCity) errors.subCity = 'Choose a sub-city';
  return errors;
}

/** Adds an address, or changes one (address). The landmark matters as much as the street: it is how couriers find a door here. */
export default function AddressDialog({
  open,
  address,
  onClose,
  onSaved,
}: {
  open: boolean;
  address: Address | null;
  onClose: () => void;
  onSaved?: (saved: Saved) => void;
}) {
  return (
    <SiteDialog open={open} onClose={onClose} label={address ? 'Edit address' : 'Add address'} bodyClass="form-dialog">
      <Form key={address?.addressId ?? 'new'} address={address} onClose={onClose} onSaved={onSaved} />
    </SiteDialog>
  );
}

function Form({
  address,
  onClose,
  onSaved,
}: {
  address: Address | null;
  onClose: () => void;
  onSaved?: ((saved: Saved) => void) | undefined;
}) {
  const [errors, setErrors] = useState<Errors>({});
  const [pin, setPin] = useState<Pin | null>(null);
  const [finding, setFinding] = useState(false);
  const create = useAction('createAddress');
  const update = useAction('updateAddress');
  const busy = create.busy || update.busy;

  const findMe = () => {
    setFinding(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setPin({ lat: coords.latitude, lng: coords.longitude });
        setFinding(false);
      },
      () => {
        setFinding(false);
        showToast('We couldn’t get your location. The landmark is enough.');
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const form = new FormData(e.currentTarget);
    const read = (name: string) => String(form.get(name) ?? '').trim();
    const values = {
      recipientName: read('recipientName'),
      contactPhone: read('contactPhone'),
      line1: read('line1'),
      landmark: read('landmark'),
      subCity: read('subCity'),
    };
    const phone = ethiopianNumber(values.contactPhone);
    const wrong = check(values, phone, !!address);
    setErrors(wrong);
    const first = Object.keys(wrong)[0];
    if (first) return e.currentTarget.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
    const moved = !address || address.subCity !== values.subCity;
    const label = read('label');
    const place = pin ?? (moved ? middleOf(values.subCity) : address.pin);
    const body = {
      recipientName: values.recipientName,
      line1: values.line1,
      landmark: values.landmark,
      subCity: values.subCity,
      ...(label && { label }),
      pin: place,
      isDefault: form.get('isDefault') === 'on',
      ...(phone && { contactPhone: phone }),
    };
    const saved = address
      ? await update.run({ params: { addressId: address.addressId }, body })
      : await create.run({ body: { ...body, contactPhone: phone ?? '' } });
    if (!saved) return;
    showToast('Address saved', undefined, true);
    onSaved?.(saved);
    onClose();
  };

  const clear = (name: keyof Errors) => () => setErrors((e) => ({ ...e, [name]: undefined }));
  const problem = create.problem ?? update.problem;
  return (
    <form className="form-dialog__form" noValidate onSubmit={submit}>
      <h2>{address ? 'Edit address' : 'Where should it go?'}</h2>
      <Field
        id="address-name"
        name="recipientName"
        label="Who is it for?"
        autoComplete="name"
        maxLength={80}
        defaultValue={address?.recipientName}
        error={errors.recipientName}
        onChange={clear('recipientName')}
      />
      <Field
        id="address-phone"
        name="contactPhone"
        label="Mobile number for the courier"
        before="+251"
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        placeholder={address ? address.contactPhoneMasked.replace(/^\+251\s*/, '') : '911 234 567'}
        error={errors.contactPhone}
        hint={address ? 'Leave it empty to keep the number you gave before' : undefined}
        onChange={clear('contactPhone')}
      />
      <Field
        id="address-line"
        name="line1"
        label="Street, building and house number"
        autoComplete="address-line1"
        maxLength={160}
        defaultValue={address?.line1}
        error={errors.line1}
        onChange={clear('line1')}
      />
      <Field
        id="address-landmark"
        name="landmark"
        label="Nearest landmark"
        maxLength={160}
        placeholder="Behind Edna Mall, blue gate"
        defaultValue={address?.landmark}
        error={errors.landmark}
        hint="A church, a bank, a school or a shop everybody knows"
        onChange={clear('landmark')}
      />
      <div className="auth-field">
        <label htmlFor="address-sub-city">Sub-city</label>
        <div className="auth-field__box">
          <select
            id="address-sub-city"
            name="subCity"
            defaultValue={address?.subCity ?? ''}
            aria-invalid={errors.subCity ? true : undefined}
            aria-describedby={errors.subCity ? 'address-sub-city-error' : undefined}
            onChange={clear('subCity')}
          >
            <option value="" disabled>
              Choose one
            </option>
            {SUB_CITIES.map(({ name }) => (
              <option key={name}>{name}</option>
            ))}
          </select>
          <Icon name="chevronDown" className="" />
        </div>
        {errors.subCity && <FieldError id="address-sub-city">{errors.subCity}</FieldError>}
      </div>
      <Field
        id="address-label"
        name="label"
        label="What do you call this place? (optional)"
        maxLength={40}
        placeholder="Home, work, Mum’s"
        defaultValue={address?.label ?? ''}
      />
      <p className="form-dialog__aside">
        {pin
          ? 'Your exact spot is saved with this address.'
          : 'At this address now? Sharing your spot helps the courier.'}{' '}
        {!pin && (
          <button type="button" className="auth-link" disabled={finding} onClick={findMe}>
            {finding ? 'Finding you' : 'Share my spot'}
          </button>
        )}
      </p>
      <label className="form-dialog__switch">
        <span>Send my parcels here unless I say otherwise</span>
        <input
          type="checkbox"
          role="switch"
          className="switch"
          name="isDefault"
          defaultChecked={address?.isDefault ?? false}
        />
      </label>
      {problem && <FieldError id="address-form">{problem.message}</FieldError>}
      <div className="form-dialog__ways">
        <button type="submit" className="pill pill--key">
          <PillText>{busy ? 'Saving' : 'Save address'}</PillText>
          <span className="pill__arrow">
            <TickIcon />
          </span>
        </button>
      </div>
    </form>
  );
}
