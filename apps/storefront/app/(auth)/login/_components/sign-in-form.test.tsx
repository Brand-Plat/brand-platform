// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it } from 'vitest';
import {
  alerts,
  closeBrowser,
  find,
  has,
  openBrowser,
  press,
  replyTo,
  sentTo,
  show,
  type,
  wentTo,
} from '@/components/checkout/testing/screen-rig';
import SignInForm from './sign-in-form';

const SESSION = 'POST /api/sessions';
const ME = 'PATCH /api/me';
const signedIn = () => document.cookie.includes('signed-in=1');

async function giveCode() {
  replyTo('POST /api/otp-challenges', { status: 201, body: { challengeId: 'challenge-1', resendAfterSeconds: 30 } });
  await show(<SignInForm signedIn={false} />);
  await type('#phone', '0911000001');
  await press('Send me a code');
  await type('#passcode', '123456');
  await press('Continue');
}

async function giveName(name: string) {
  replyTo(SESSION, { status: 201, body: { isNewCustomer: true } });
  await giveCode();
  await type('#name', name);
  await press('Continue');
}

beforeEach(() => openBrowser(`/login?target=${encodeURIComponent('/checkout/address/')}`, false));
afterEach(closeBrowser);

it('opens a session with the code and takes a known customer where they were going', async () => {
  replyTo(SESSION, { status: 201, body: { isNewCustomer: false } });
  await giveCode();
  expect(sentTo(SESSION)).toEqual([
    {
      route: SESSION,
      key: expect.any(String),
      body: { challengeId: 'challenge-1', code: '123456', device: { platform: 'web' } },
    },
  ]);
  expect(signedIn()).toBe(true);
  expect(wentTo()).toEqual(['go /checkout/address/']);
});

it('never leads to another site after signing in', async () => {
  openBrowser(`/login?target=${encodeURIComponent('https://elsewhere.test/')}`, false);
  replyTo(SESSION, { status: 201, body: { isNewCustomer: false } });
  await giveCode();
  expect(wentTo()).toEqual(['go /myaccount/']);
});

it('stays signed out, and says why, when the code is refused', async () => {
  replyTo(SESSION, { status: 422, body: { code: 'OTP_INVALID', detail: 'That code is wrong.' } });
  await giveCode();
  expect(alerts()).toEqual(['That code is wrong.']);
  expect(signedIn()).toBe(false);
  expect(wentTo()).toEqual([]);
});

it('asks a new customer for a name, and saves it before going on', async () => {
  replyTo(ME, { status: 200, body: {} });
  await giveName('  Test Customer ');
  expect(sentTo(ME)).toEqual([{ route: ME, key: expect.any(String), body: { name: 'Test Customer' } }]);
  expect(signedIn()).toBe(true);
  expect(wentTo()).toEqual(['go /checkout/address/']);
});

it('puts a new customer in the name field and does not leave before it is filled in', async () => {
  await giveName(' T ');
  expect(sentTo(ME)).toEqual([]);
  expect(alerts()).toEqual(['Enter your name']);
  expect(document.activeElement).toBe(find('#name'));
  expect(wentTo()).toEqual([]);
});

it('stays on the name, and says why, when it could not be saved', async () => {
  replyTo(ME, { status: 500, body: { detail: 'Try again later.' } });
  await giveName('Test Customer');
  expect(alerts()).toEqual(['Try again later.']);
  expect(wentTo()).toEqual([]);
});

it('forgets the sign-in mark of a session that is over', async () => {
  openBrowser('/login');
  await show(<SignInForm signedIn={false} />);
  expect(signedIn()).toBe(false);
});

it('sends a form that was submitted before the page was ready', async () => {
  const early = document.createElement('form');
  document.body.append(early);
  let submits = 0;
  early.addEventListener('submit', (e) => {
    e.preventDefault();
    submits += 1;
  });
  Object.assign(window, { signInEarly: early });
  await show(<SignInForm signedIn={false} />);
  expect(submits).toBe(1);
  expect(window).toMatchObject({ signInStarted: true, signInEarly: undefined });
  expect(has('#phone')).toBe(true);
});
