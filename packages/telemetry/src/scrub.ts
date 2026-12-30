import { errorFields, isErrorCode, isErrorType, isStackText } from './error-fields.ts';

const NAMED = '[removed]';
const TEXT = '[removed:text]';
const WORD = '[removed:word]';
const OBJECT = '[removed:object]';
const KEY = '[removed-key]';
const MAX_ITEMS = 50;
const MAX_LENGTH = 64;
/** Twelve digits is a Fayda number, a card number or a phone with its country code; no id, count or amount is that long (R-SEC-010). */
const MAX_WHOLE = 99_999_999_999;

const PERSONAL_WORDS = new Set(
  `phone msisdn mobile tel email mail address street kebele woreda subcity landmark house lat lng lon latitude longitude
  location coordinates pin geo ip password passcode passwd otp totp token secret authorization cookie credential
  signature name firstname lastname fullname birthdate dob birth fayda iban cvv`.split(/\s+/),
);
const PERSONAL_PARTS =
  /phone|msisdn|passw|passcode|secret|token|address|email|(?:first|last|full|customer)name|authorization|cookie|credential|apikey|privatekey|deviceid|faydaid|nationalid|cardnumber|giftcardcode|otpcode/;

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const HEX_ID = /^(?=.*[a-f])(?:[0-9a-f]{16}|[0-9a-f]{32}|[0-9a-f]{40})$/;
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z)?$/;
const RELEASE = /^\d{4}\.\d{2}\.\d{2}\.\d{1,4}\+[0-9a-f]{7,40}$/;
const WHOLE = /^-?\d{1,11}$/;
const CODE = /^(?:[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*|[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*)$/;
const CATALOGUE_CODE = /^[A-Z]+(?:_[A-Z]+)+$/;
const PHONE = /(?<!\d)(?:251|0)?[79]\d{8}(?!\d)/;
const LONG_DIGITS = /\d{12}/;
const IPV4 = /(?<!\d)\d{1,3}(?:[._-]\d{1,3}){3}(?!\d)/;
const OPAQUE = /(?=[a-zA-Z]*\d)[a-zA-Z0-9]{20}/;
const ROUTE = /^\/$|^(?:\/(?:[a-z][a-z0-9-]*|:[a-zA-Z]+|\{[a-zA-Z]+\}|\*))+(?::[a-z]+)?$/;
const METHOD = /^(?:GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS)$/;
const EVENT = /^[a-z][a-z0-9]*(?:[_-][a-z0-9]+)*(?:\.[a-z0-9]+(?:[_-][a-z0-9]+)*)+$/;
const FIELD = /^[a-z][A-Za-z0-9_.]{0,63}$/;
const STOCK_LOCATION_ID = /^(?:l|[a-z]+L)ocationId$/;

/** Digits are also read without the separators that split them, as in `0911-234-567` (R-SEC-010). */
const isPersonal = (value: string) =>
  IPV4.test(value) ||
  OPAQUE.test(value) ||
  [value, value.replace(/[._-]/g, '')].some((digits) => PHONE.test(digits) || LONG_DIGITS.test(digits));
const isCode = (value: string) => value.length <= MAX_LENGTH && CODE.test(value) && !isPersonal(value);
const isIdOrNumber = (value: string) =>
  [UUID, HEX_ID, TIMESTAMP, RELEASE].some((shape) => shape.test(value)) || (WHOLE.test(value) && !PHONE.test(value));
/** Whether a log line keeps this event name and a span this name (R-OBS-002). */
export const isEventName = (value: string): boolean => EVENT.test(value) && isCode(value);

/** The words and route templates a value may be. No shape tells a code from a name, so any other is removed (R-SEC-010). */
export type Vocabulary = ReadonlySet<string>;
type Rule = (value: string, vocabulary: Vocabulary) => boolean;

const isWord: Rule = (value, vocabulary) => isCode(value) && vocabulary.has(value);
const isRoute: Rule = (value, vocabulary) => ROUTE.test(value) && vocabulary.has(value);

/** The event name, and OpenTelemetry attribute names whose words or values would otherwise be refused (R-OBS-003). */
const CONVENTIONS: Readonly<Record<string, Rule>> = {
  event: isEventName,
  'http.route': isRoute,
  'http.request.method': (value) => METHOD.test(value),
  'server.address': isWord,
  'db.system.name': isWord,
  'db.collection.name': isWord,
  'db.operation.name': isWord,
  'messaging.destination.name': isWord,
  'error.type': isErrorType,
  'exception.type': isErrorType,
  'exception.code': isErrorCode,
  'exception.stacktrace': isStackText,
  'exception.cause.type': isErrorType,
  'exception.cause.code': isErrorCode,
};

const wordsOf = (key: string) =>
  key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/);

const numberOf = (value: number) => {
  if (!Number.isFinite(value)) return null;
  return Math.abs(value) > MAX_WHOLE || PHONE.test(String(Math.trunc(value))) ? TEXT : value;
};

function textOf(value: string, vocabulary: Vocabulary): string {
  if (isIdOrNumber(value)) return value;
  if (!isCode(value)) return TEXT;
  return vocabulary.has(value) ? value : WORD;
}

function scalarOf(value: unknown, vocabulary: Vocabulary): unknown {
  if (value === null || typeof value === 'boolean') return value;
  if (typeof value === 'string') return textOf(value, vocabulary);
  if (typeof value === 'bigint') return textOf(String(value), vocabulary);
  if (typeof value === 'number') return numberOf(value);
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
  return OBJECT;
}

function fieldValueOf(value: unknown, vocabulary: Vocabulary): unknown {
  if (value instanceof Error) return errorFields(value);
  if (Array.isArray(value)) return value.slice(0, MAX_ITEMS).map((item) => scalarOf(item, vocabulary));
  return scalarOf(value, vocabulary);
}

function codeOf(value: unknown, words: string[], vocabulary: Vocabulary): unknown {
  const isStatus = typeof value === 'number' && words.includes('status') && value >= 100 && value <= 599;
  const isListed = typeof value === 'string' && CATALOGUE_CODE.test(value) && vocabulary.has(value);
  return isStatus || isListed ? value : NAMED;
}

const isPersonalName = (words: string[]) =>
  words.some((word) => PERSONAL_WORDS.has(word)) || PERSONAL_PARTS.test(words.join(''));

function fieldOf(key: string, value: unknown, vocabulary: Vocabulary): [string, unknown] {
  const convention = Object.hasOwn(CONVENTIONS, key) ? CONVENTIONS[key] : undefined;
  if (convention) return [key, typeof value === 'string' && convention(value, vocabulary) ? value : TEXT];
  if (!FIELD.test(key) || isPersonal(key)) return [KEY, NAMED];
  if (value === null || typeof value === 'boolean') return [key, value];
  if (STOCK_LOCATION_ID.test(key)) return [key, typeof value === 'string' && UUID.test(value) ? value : NAMED];
  const words = wordsOf(key);
  if (isPersonalName(words)) return [key, NAMED];
  if (words.some((word) => /^codes?$/.test(word))) return [key, codeOf(value, words, vocabulary)];
  return [key, fieldValueOf(value, vocabulary)];
}

/**
 * The only way a value reaches a log line or a trace. It keeps ids, numbers, times and the words of the vocabulary and
 * removes everything else, because a name or an address has no shape to search for (R-SEC-010, SECURITY_COMPLIANCE.md
 * section 6). Fields are flat: an object is removed whole, because its keys can hold what a customer typed.
 */
export const scrub = (fields: object, vocabulary: Vocabulary): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(fields)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => fieldOf(key, value, vocabulary)),
  );

/** A span is named after its operation or a registered route template; any other name could be a customer's (R-OBS-002). */
export function spanName(name: string, vocabulary: Vocabulary): string {
  const [method = '', route = '', ...rest] = name.split(' ');
  const isRequest = METHOD.test(method) && isRoute(route, vocabulary) && rest.length === 0;
  return isRequest || isEventName(name) ? name : 'unnamed';
}
