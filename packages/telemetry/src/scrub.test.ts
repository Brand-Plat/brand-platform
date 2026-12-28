import { readFileSync } from 'node:fs';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { scrub as scrubWith } from './scrub.ts';

const words = new Set(['SUCCEEDED', 'chapa', 'api.chapa.co', 'STOCK_INSUFFICIENT', 'Abebe', '0911234567']);
const scrub = (fields: object) => scrubWith(fields, words);
const textOf = (value: unknown) => JSON.stringify(scrub({ value }));

describe('a field named for personal data or a secret', () => {
  const gate = readFileSync(new URL('../../../tools/check-log-fields.mjs', import.meta.url), 'utf8');
  const gateNames = /SENSITIVE = \/\^\(\?:([\w|]+)\)/.exec(gate)?.[1]?.split('|') ?? [];

  it('covers the names the log gate refuses', () => {
    expect(gateNames.length).toBeGreaterThan(20);
  });

  it.each([
    ...gateNames,
    'customer_phone',
    'recipientName',
    'ip',
    'clientIp',
    'client.address',
    'lat',
    'pinLng',
    'latitude',
    'authorization',
    'cookie',
    'otpCode',
    'giftCardCode',
  ])('%s loses its value, whatever the value is', (name) => {
    expect(scrub({ [name]: 'chapa' })).toEqual({ [name]: '[removed]' });
    expect(scrub({ [name]: 9.0301 })).toEqual({ [name]: '[removed]' });
    expect(scrub({ [name]: { inner: 'ok' } })).toEqual({ [name]: '[removed]' });
  });

  it('is found at any depth', () => {
    expect(scrub({ order: { recipients: [{ phone: 'ok', orderId: 7 }] } })).toEqual({
      order: { recipients: [{ phone: '[removed]', orderId: 7 }] },
    });
  });
});

describe('a value in a field with a harmless name', () => {
  it.each([
    ['international phone', '+251911234567'],
    ['phone without plus', '251911234567'],
    ['local phone', '0911234567'],
    ['second operator phone', '0711234567'],
    ['phone as a number', 251911234567],
    ['phone inside a code', 'order-0911234567'],
    ['phone inside a constant', 'SMS_251911234567'],
    ['name', 'Abebe'],
    ['full name', 'Abebe Bikila'],
    ['Ethiopic name', 'አበበ ቢቂላ'],
    ['address', 'Bole road, house 12'],
    ['IPv4', '196.188.120.4'],
    ['IPv4 inside a code', 'host.196.188.120.4'],
    ['IPv6', '2001:db8::1'],
    [
      'bearer token',
      `Bearer ${['header', 'payload', 'signature'].map((part) => Buffer.from(part).toString('base64url')).join('.')}`,
    ],
    ['opaque token', 'k3j9x'.repeat(5)],
    ['256-bit hex secret', 'a'.repeat(63).concat('1')],
    ['Fayda number', '123456789012'],
    ['card number', '1234567890123456'],
    ['card number as a number', 1234567890123456],
    ['email', 'abebe@example.com'],
    ['URL', 'https://example.com/orders?phone=1'],
    ['sentence', 'payment failed for customer'],
    ['line break', 'paid\nlevel=error'],
  ])('%s is removed', (_, value) => {
    expect(scrub({ value })).toEqual({ value: '[removed:text]' });
  });
});

describe('a word', () => {
  it.each(['abebe', 'ABEBE', 'abebe.kebede', 'abebe-kebede', 'ABEBE_KEBEDE', 'FAILED'])(
    '%s that is not in the vocabulary is removed',
    (value) => {
      expect(scrub({ status: value })).toEqual({ status: '[removed:word]' });
    },
  );

  it('in the vocabulary is kept', () => {
    expect(scrub({ outcome: 'SUCCEEDED', provider: 'chapa' })).toEqual({ outcome: 'SUCCEEDED', provider: 'chapa' });
  });

  it.each(['abebe', 'Abebe', 'abebe kebede', 'order.0911234567'])('%s is not an event name', (event) => {
    expect(scrub({ event })).toEqual({ event: '[removed:text]' });
  });

  it('an event name has two parts or more', () => {
    expect(scrub({ event: 'payment.confirmation.completed' })).toEqual({ event: 'payment.confirmation.completed' });
  });
});

describe('a value that needs its own rule', () => {
  it('a code field keeps a catalogue code', () => {
    expect(scrub({ errorCode: 'STOCK_INSUFFICIENT' })).toEqual({ errorCode: 'STOCK_INSUFFICIENT' });
  });

  it.each(['482913', 482913, 'ABCD1234EFGH', 'GIFT_1234', 'summer', 'ABEBE_KEBEDE', 'SUCCEEDED'])(
    'a code field loses the code %s',
    (code) => {
      expect(scrub({ code })).toEqual({ code: '[removed]' });
    },
  );

  it.each([
    ['class instance', new URL('https://example.com')],
    ['map', new Map([['a', 'b']])],
    ['buffer', Buffer.from('ok')],
    ['function', () => 'ok'],
    ['symbol', Symbol('ok')],
  ])('a %s is removed whole', (_, value) => {
    expect(scrub({ value })).toEqual({ value: '[removed:object]' });
  });

  it('a key that is not an identifier is removed with its value', () => {
    const keyed = Object.fromEntries(['Abebe', '0911234567', 'x.0911234567'].map((key) => [key, 1]));
    expect(scrub(keyed)).toEqual({ '[removed-key]': '[removed]' });
  });

  it('nesting without an end stops', () => {
    const loop: Record<string, unknown> = { count: 1 };
    loop.self = loop;
    expect(JSON.stringify(scrub(loop))).toContain('[removed:depth]');
  });
});

describe('operational values pass unchanged', () => {
  it.each([
    ['uuid', '0197b2c4-7a10-7c3e-9d11-9112345678ab'],
    ['release id', '2026.12.28.3+3073591'],
    ['timestamp', '2026-12-28T07:36:05.449Z'],
    ['constant', 'SUCCEEDED'],
    ['provider', 'chapa'],
    ['minor units', '125000'],
    ['number', 12.345678],
    ['boolean', false],
    ['nothing', null],
  ])('%s', (_, value) => {
    expect(scrub({ value })).toEqual({ value });
  });

  it('a big integer and a date become text', () => {
    expect(scrub({ amountMinor: 125000n, at: new Date(0) })).toEqual({
      amountMinor: '125000',
      at: '1970-01-01T00:00:00.000Z',
    });
  });

  it('no uuid, trace id, span id or commit is ever mistaken for a phone', () => {
    const hex = (size: number) => fc.stringMatching(new RegExp(`^[0-9a-f]{${size}}$`));
    fc.assert(
      fc.property(fc.oneof(fc.uuid(), hex(32), hex(16), hex(40)), (value) => {
        fc.pre(/[a-f]/.test(value));
        expect(textOf(value)).toBe(JSON.stringify({ value }));
      }),
    );
  });

  it('no Ethiopian mobile number survives, in any form or place', () => {
    const number = fc
      .tuple(fc.constantFrom('+251', '251', '0', ''), fc.constantFrom('9', '7'), fc.stringMatching(/^\d{8}$/))
      .map((parts) => parts.join(''));
    fc.assert(
      fc.property(number, fc.constantFrom('', 'ref-', 'ref.', 'REF_'), (phone, before) => {
        expect(textOf(`${before}${phone}`)).not.toContain(phone.slice(-9));
      }),
    );
  });
});

describe('an error', () => {
  const planted = 'Abebe 0911234567 Bole road 196.188.120.4';

  it('keeps its type, code and location and loses its message', () => {
    const error = Object.assign(new TypeError(`${planted}\n    at Abebe (packages/bole.ts:1:2)`), {
      code: 'ECONNREFUSED',
    });
    const out = scrub({ error }) as { error: { type: string; code: string; stack: string[] } };
    expect(out.error.type).toBe('TypeError');
    expect(out.error.code).toBe('ECONNREFUSED');
    expect(out.error.stack[0]).toMatch(/packages\/telemetry\/src\/scrub\.test\.ts:\d+:\d+/);
    expect(JSON.stringify(out)).not.toMatch(/Abebe|0911|[Bb]ole|196\.188|Users|home/);
  });

  it('names a file outside the repository without its folder', () => {
    const error = new Error('x');
    error.stack = 'Error: x\n    at place (C:\\Users\\abebe\\shop\\orders.ts:3:7)';
    expect(scrub({ error })).toEqual({ error: { type: 'Error', stack: ['orders.ts:3:7 place'] } });
  });

  it('keeps the safe fields of a database error and drops its detail', () => {
    const error = Object.assign(new Error('duplicate key'), {
      code: '23505',
      constraint: 'customers_phone_hash_key',
      detail: 'Key (phone)=(0911234567) already exists.',
    });
    expect(scrub({ error })).toMatchObject({ error: { code: '23505', constraint: 'customers_phone_hash_key' } });
    expect(JSON.stringify(scrub({ error }))).not.toMatch(/0911|duplicate|detail/);
  });

  it('treats its causes the same way, and stops', () => {
    const root = new Error(planted);
    root.cause = root;
    const text = JSON.stringify(
      scrub({ error: new Error('outer', { cause: new RangeError(planted, { cause: root }) }) }),
    );
    expect(text).toContain('RangeError');
    expect(text).not.toMatch(/Abebe|0911|Bole|196\.188|outer/);
  });

  it('with a type or code that is not one loses it', () => {
    const error = Object.assign(new Error('x'), { name: 'Abebe Bikila', code: '0911234567' });
    expect(JSON.stringify(scrub({ error }))).not.toMatch(/Abebe|0911/);
  });
});
