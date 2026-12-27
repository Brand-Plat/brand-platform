// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { addressOf } from '@/components/checkout/testing/checkout-data';
import {
  alerts,
  closeBrowser,
  find,
  holdBack,
  isDisabled,
  loseConnection,
  openBrowser,
  pageText,
  press,
  replyTo,
  sentTo,
  show,
  type,
} from '@/components/checkout/testing/screen-rig';
import AddressDialog, { type Address } from './address-dialog';

const CREATE = 'POST /api/me/addresses';
const UPDATE = 'PATCH /api/me/addresses/a';
const saved = { status: 200, body: { addressId: 'a' } };
const home = addressOf('a', { label: 'Home', isDefault: true }) as Address;
let told: unknown[] = [];
const open = (address: Address | null) =>
  show(
    <AddressDialog
      open
      address={address}
      onClose={() => told.push('closed')}
      onSaved={(address) => told.push(address)}
    />,
  );

async function fillIn() {
  await type('[name="recipientName"]', ' Test Receiver ');
  await type('[name="contactPhone"]', '0911000002');
  await type('[name="line1"]', 'Test Street 2');
  await type('[name="landmark"]', 'Test Tower');
  await type('[name="subCity"]', 'Yeka');
}
const filled = {
  recipientName: 'Test Receiver',
  contactPhone: '+251911000002',
  line1: 'Test Street 2',
  landmark: 'Test Tower',
  subCity: 'Yeka',
  pin: { lat: 9.0378, lng: 38.8021 },
  isDefault: false,
};

beforeEach(() => {
  openBrowser('/myaccount/addresses/');
  told = [];
});
afterEach(closeBrowser);

it('names every field that is missing, goes to the first, and sends nothing', async () => {
  await open(null);
  await press('Save address');
  expect(alerts()).toEqual([
    'Enter who the parcel is for',
    'Enter an Ethiopian mobile number, like 0911 234 567',
    'Enter the street, building and house number',
    'Enter something nearby the courier can find',
    'Choose a sub-city',
  ]);
  expect(document.activeElement).toBe(find('[name="recipientName"]'));
  expect(sentTo(CREATE)).toEqual([]);
});

it('takes the message away from a field that is being filled in', async () => {
  await open(null);
  await press('Save address');
  await type('[name="line1"]', 'T');
  expect(alerts()).toHaveLength(4);
});

it('saves a new address, pinned to the middle of its sub-city, then closes', async () => {
  await open(null);
  await fillIn();
  replyTo(CREATE, saved);
  await press('Save address');
  expect(sentTo(CREATE)).toEqual([{ route: CREATE, key: expect.any(String), body: filled }]);
  expect(told).toEqual([saved.body, 'closed']);
  expect(pageText()).toContain('Address saved');
});

it('sends the exact spot, the label and the default when they are given', async () => {
  vi.stubGlobal('navigator', {
    geolocation: {
      getCurrentPosition: (ok: PositionCallback) =>
        ok({ coords: { latitude: 9.1, longitude: 38.9 } } as GeolocationPosition),
    },
  });
  await open(null);
  await fillIn();
  await type('[name="label"]', 'Work');
  await press(find('[name="isDefault"]'));
  await press('Share my spot');
  replyTo(CREATE, saved);
  await press('Save address');
  expect(sentTo(CREATE)[0]?.body).toEqual({ ...filled, label: 'Work', isDefault: true, pin: { lat: 9.1, lng: 38.9 } });
});

it('goes on without the spot when it cannot be found', async () => {
  vi.stubGlobal('navigator', {
    geolocation: { getCurrentPosition: (_: unknown, failed: () => void) => failed() },
  });
  await open(null);
  await press('Share my spot');
  expect(pageText()).toContain('We couldn’t get your location. The landmark is enough.');
  expect(isDisabled('Share my spot')).toBe(false);
});

it('keeps the number and the pin of an address that is changed without them', async () => {
  await open(home);
  await type('[name="line1"]', 'Test Street 3');
  replyTo(UPDATE, saved);
  await press('Save address');
  expect(sentTo(UPDATE)[0]?.body).toEqual({
    recipientName: 'Test a',
    line1: 'Test Street 3',
    landmark: 'Test Landmark',
    subCity: 'Bole',
    label: 'Home',
    isDefault: true,
    pin: { lat: 9.5, lng: 38.5 },
  });
});

it('moves the pin with the sub-city, and sends a new number', async () => {
  await open(home);
  await type('[name="subCity"]', 'Yeka');
  await type('[name="contactPhone"]', '0911000003');
  replyTo(UPDATE, saved);
  await press('Save address');
  expect(sentTo(UPDATE).map((s) => s.body)).toEqual([
    expect.objectContaining({ contactPhone: '+251911000003', pin: filled.pin }),
  ]);
});

it('checks a new number for an address that is changed', async () => {
  await open(home);
  await type('[name="contactPhone"]', '123');
  await press('Save address');
  expect(alerts()).toEqual(['Enter an Ethiopian mobile number, like 0911 234 567']);
  expect(sentTo(UPDATE)).toEqual([]);
});

it('stays open and says why when it is refused', async () => {
  await open(null);
  await fillIn();
  replyTo(CREATE, { status: 422, body: { detail: 'We do not deliver there.' } });
  await press('Save address');
  expect(alerts()).toEqual(['We do not deliver there.']);
  expect(told).toEqual([]);
});

it('keeps the key for a retry after a lost reply, and sends once while it waits', async () => {
  await open(null);
  await fillIn();
  loseConnection(CREATE);
  await press('Save address');
  holdBack(CREATE);
  await press('Save address');
  await press('Saving');
  expect(sentTo(CREATE)).toHaveLength(2);
  expect(new Set(sentTo(CREATE).map((s) => s.key)).size).toBe(1);
});
