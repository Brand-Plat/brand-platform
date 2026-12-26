// @vitest-environment happy-dom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { click, find, mount, type } from '@/components/site/mount.testing';
import GiftCardPage from './gift-card-page';

const amount = () => find<HTMLInputElement>('.gift-form__amount input');
const phone = () => find<HTMLInputElement>('input[name="recipient"]');
const said = () => document.querySelector('.gift-form__note')?.textContent ?? null;
const send = () =>
  act(async () => void find('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));

const wrong = () => [amount(), phone()].map((field) => field.getAttribute('aria-invalid'));

let page: ReturnType<typeof mount>;
let sent: unknown[];
beforeEach(() => {
  sent = [];
  vi.stubGlobal('fetch', async (_: string, init?: RequestInit) => {
    if (init?.body) sent.push(JSON.parse(String(init.body)));
    return Response.json({}, { status: init?.body ? 200 : 404 });
  });
  page = mount(<GiftCardPage design="/gift-card.svg" />);
});
afterEach(() => {
  page.unmount();
  vi.unstubAllGlobals();
});

describe('choosing a gift card', () => {
  it('takes the amount of a chip', () => {
    click(find('.gift-form__chips button'));
    expect(amount().value).toBe('1000');
    expect(find('.gift-form__chips button').getAttribute('aria-pressed')).toBe('true');
  });

  it('keeps only the digits of a typed amount', () => {
    type(amount(), '4x99');
    expect(amount().value).toBe('499');
  });

  it('puts the amount, in santim, and the number and message in the bag', async () => {
    click(find('.gift-form__chips button'));
    type(phone(), '911 000 000');
    find<HTMLTextAreaElement>('textarea').value = ' Enjoy ';
    await send();
    expect(sent).toEqual([
      { amount: { amountMinor: 100_000, currency: 'ETB' }, recipientPhone: '+251911000000', message: 'Enjoy' },
    ]);
  });
});

describe('a gift card that can’t be bought', () => {
  it.each([
    { what: 'an amount outside the limits', birr: '499', text: 'Choose a whole amount', fields: ['true', null] },
    { what: 'a missing number', birr: '500', text: 'Ethiopian mobile number', fields: [null, 'true'] },
  ])('is refused for $what, at that field', async ({ birr, text, fields }) => {
    type(amount(), birr);
    await send();
    expect(said()).toContain(text);
    expect(wrong()).toEqual(fields);
    expect(sent).toEqual([]);
  });

  it.each([
    { field: 'amount', birr: '499', retype: () => type(amount(), '500') },
    { field: 'number', birr: '500', retype: () => type(phone(), '9') },
  ])('says nothing more once its $field is typed again', async ({ birr, retype }) => {
    type(amount(), birr);
    await send();
    retype();
    expect(said()).toBeNull();
    expect(wrong()).toEqual([null, null]);
  });
});
