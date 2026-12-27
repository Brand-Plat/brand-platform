// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  alerts,
  closeBrowser,
  control,
  fill,
  find,
  has,
  holdBack,
  isDisabled,
  loseConnection,
  openBrowser,
  pageText,
  press,
  replyTo,
  sentTo,
  show,
} from '@/testing/screen';
import PhoneCode, { type Proof } from './phone-code';

const ASK = 'POST /api/otp-challenges';
const challenge = (challengeId: string, resendAfterSeconds = 30) => ({
  status: 201,
  body: { challengeId, resendAfterSeconds },
});
let proofs: Proof[] = [];
const right = async (proof: Proof) => {
  proofs.push(proof);
  return null;
};
const silent = (proof: Proof) => {
  proofs.push(proof);
  return new Promise<null>(() => {});
};
const open = (onCode: (proof: Proof) => Promise<string | null> = right, check?: (phone: string) => string | null) =>
  show(<PhoneCode purpose="LOGIN" title="Sign in" onCode={onCode} {...(check && { check })} />);

async function askForCode() {
  await fill('#phone', '0911 000 001');
  await press('Send me a code');
}

beforeEach(() => {
  openBrowser('/login');
  proofs = [];
});
afterEach(closeBrowser);

it('asks for a code for the number in its full form, with an idempotency key', async () => {
  replyTo(ASK, challenge('challenge-1'));
  await open();
  await askForCode();
  expect(sentTo(ASK)).toEqual([
    { route: ASK, key: expect.any(String), body: { phone: '+251911000001', purpose: 'LOGIN' } },
  ]);
  expect(pageText()).toContain('+251 911 000 001');
  expect(document.activeElement).toBe(find('#passcode'));
});

it.each([
  ['is not an Ethiopian mobile number', '12345', undefined, 'Enter an Ethiopian mobile number, like 0911 234 567'],
  ['the screen refuses', '0911000001', () => 'That is your number now', 'That is your number now'],
])('sends nothing for a number that %s', async (_, typed, check, message) => {
  await open(right, check);
  await fill('#phone', typed);
  await press('Send me a code');
  expect(sentTo(ASK)).toEqual([]);
  expect(alerts()).toEqual([message]);
  expect(document.activeElement).toBe(find('#phone'));
});

it('sends once while the first request is still out', async () => {
  const give = holdBack(ASK);
  await open();
  await askForCode();
  await press('Sending your code');
  await give(201, challenge('challenge-1').body);
  expect(sentTo(ASK)).toHaveLength(1);
  expect(has('#passcode')).toBe(true);
});

const LIMITED = { status: 429, body: { code: 'RATE_LIMITED', detail: 'Wait a minute.' } };

it('says why a code could not be sent', async () => {
  replyTo(ASK, LIMITED);
  await open();
  await askForCode();
  expect(alerts()).toEqual(['Wait a minute.']);
});

it('lets the customer try again after a code could not be sent', async () => {
  replyTo(ASK, LIMITED, challenge('challenge-1'));
  await open();
  await askForCode();
  await press('Send me a code');
  expect(has('#passcode')).toBe(true);
});

it('says so when the server cannot be reached', async () => {
  loseConnection(ASK);
  await open();
  await askForCode();
  expect(alerts()).toEqual(['We can’t reach the server. Check your connection and try again.']);
});

it('hands over the challenge, the code and the number', async () => {
  replyTo(ASK, challenge('challenge-1'));
  await open();
  await askForCode();
  await fill('#passcode', '12 34-56');
  await press('Continue');
  expect(proofs).toEqual([{ challengeId: 'challenge-1', code: '123456', phone: '+251911000001' }]);
  expect(alerts()).toEqual([]);
});

it('does not check a code that is too short', async () => {
  replyTo(ASK, challenge('challenge-1'));
  await open();
  await askForCode();
  await fill('#passcode', '12345');
  await press('Continue');
  expect(proofs).toEqual([]);
  expect(alerts()).toEqual(['Enter all six digits']);
});

it('empties the code and says why when it is refused', async () => {
  replyTo(ASK, challenge('challenge-1'));
  await open(async () => 'That code is wrong');
  await askForCode();
  await fill('#passcode', '123456');
  control('Continue').focus();
  await press('Continue');
  expect(alerts()).toEqual(['That code is wrong']);
  expect(find<HTMLInputElement>('#passcode').value).toBe('');
  expect(document.activeElement).toBe(find('#passcode'));
});

it('says so and lets the customer try again when the check itself fails', async () => {
  replyTo(ASK, challenge('challenge-1'));
  await open(() => Promise.reject(new Error('broken')));
  await askForCode();
  await fill('#passcode', '123456');
  await press('Continue');
  expect(alerts()).toEqual(['Something went wrong. Try again.']);
  expect(control('Continue').textContent).toBe('Continue');
});

it.each([
  ['brings the focus back to the field when a new code is sent', challenge('challenge-2', 0), true],
  ['leaves the focus alone when no new code could be sent', LIMITED, false],
])('%s', async (_, second, isBack) => {
  replyTo(ASK, challenge('challenge-1', 0), second);
  await open();
  await askForCode();
  control('Send a new code').focus();
  await press('Send a new code');
  expect(sentTo(ASK)).toHaveLength(2);
  expect(document.activeElement === find('#passcode')).toBe(isBack);
});

it('checks a code once while the answer is still out', async () => {
  replyTo(ASK, challenge('challenge-1', 0));
  await open(silent);
  await askForCode();
  await fill('#passcode', '123456');
  await press('Continue');
  await press('Checking');
  expect(proofs).toHaveLength(1);
  expect(isDisabled('Send a new code')).toBe(true);
});

it('does not offer a new code before the wait is over', async () => {
  replyTo(ASK, challenge('challenge-1', 30));
  await open();
  await askForCode();
  expect(pageText()).toContain('You can ask for a new code in 30 seconds.');
  expect(() => control('Send a new code')).toThrow();
});

it('asks for a new code for the same number after the wait, and empties the field', async () => {
  replyTo(ASK, challenge('challenge-1', 1), challenge('challenge-2'));
  await open();
  await askForCode();
  await fill('#passcode', '123');
  await vi.waitFor(() => control('Send a new code'), 3000);
  await press('Send a new code');
  expect(sentTo(ASK).map((s) => s.body)).toEqual(Array(2).fill({ phone: '+251911000001', purpose: 'LOGIN' }));
  expect(find<HTMLInputElement>('#passcode').value).toBe('');
});

it('checks the code against the newest challenge', async () => {
  replyTo(ASK, challenge('challenge-1', 0), challenge('challenge-2'));
  await open();
  await askForCode();
  await press('Send a new code');
  await fill('#passcode', '654321');
  await press('Continue');
  expect(proofs).toEqual([{ challengeId: 'challenge-2', code: '654321', phone: '+251911000001' }]);
});

it('goes back to the number as it was typed', async () => {
  replyTo(ASK, challenge('challenge-1'));
  await open();
  await askForCode();
  await press('Change it');
  expect(find<HTMLInputElement>('#phone').value).toBe('0911 000 001');
});
