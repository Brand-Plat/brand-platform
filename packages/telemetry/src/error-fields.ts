import path from 'node:path';

const TYPE = /^(?:[A-Z][A-Za-z0-9]*)?(?:Error|Exception)$/;
const SYSTEM_CODE = /^[A-Z][A-Z_]{2,40}$/;
const SQLSTATE = /^[0-9A-Z]{5}$/;
const CONSTRAINT = /^[a-z][a-z_]{0,62}$/;
const SYSCALL = /^[a-z][a-z_]{0,31}$/;
const FRAME = /^\s+at (?:(.*) \()?(.+:\d+:\d+)\)?$/;
const FUNCTION = /^(?:async |new )*([\w$.<>#]{1,80})/;
const LOCATION = /^(?:node:|(?:apps|packages|node_modules)\/|[\w-]+\.[cm]?[jt]sx?(?=:))[\w@.+/:$-]*:\d+:\d+$/;
const SAFE_FRAME = /^\S+:\d+:\d+(?: [\w$.<>#]{1,80})?$/;
const MAX_FRAMES = 20;
const MAX_CAUSES = 3;

export type ErrorFields = {
  type: string;
  code?: string;
  constraint?: string;
  syscall?: string;
  stack: string[];
  cause?: ErrorFields;
};

function locationOf(raw: string): string | undefined {
  const file = raw.replace(/^file:\/\//, '').replaceAll('\\', '/');
  const root = Math.max(...['/apps/', '/packages/', '/node_modules/'].map((dir) => file.lastIndexOf(dir)));
  const short = file.startsWith('node:') ? file : root >= 0 ? file.slice(root + 1) : path.posix.basename(file);
  return LOCATION.test(short) ? short : undefined;
}

function framesOf(error: Error): string[] {
  const stack = typeof error.stack === 'string' ? error.stack : '';
  const message = String(error.message);
  const [type = ''] = /^[^\n:]*/.exec(stack) ?? [];
  const headers = message ? [`${type}: ${message}\n`] : [`${type}\n`, `${type}: \n`];
  const header = headers.find((text) => stack.startsWith(text));
  // a message changed since the stack was taken cannot be cut from it, and its lines can look like frames (R-SEC-011)
  if (header === undefined) return [];
  return stack
    .slice(header.length)
    .split('\n')
    .flatMap((line) => {
      const [, name = '', raw = ''] = FRAME.exec(line) ?? [];
      const location = locationOf(raw);
      const called = FUNCTION.exec(name)?.[1];
      return location ? [called ? `${location} ${called}` : location] : [];
    })
    .slice(0, MAX_FRAMES);
}

const kept = (error: object, field: string, ...shapes: RegExp[]) => {
  const value: unknown = Reflect.get(error, field);
  return typeof value === 'string' && shapes.some((shape) => shape.test(value)) ? { [field]: value } : {};
};

function readFields(error: Error, causes: number): ErrorFields {
  return {
    type: TYPE.test(error.name) ? error.name : 'Error',
    ...kept(error, 'code', SYSTEM_CODE, SQLSTATE),
    ...kept(error, 'constraint', CONSTRAINT),
    ...kept(error, 'syscall', SYSCALL),
    stack: framesOf(error),
    ...(error.cause instanceof Error && causes > 0 ? { cause: readFields(error.cause, causes - 1) } : {}),
  };
}

/** What may be said about an error: never its message, which can repeat what a customer typed (R-SEC-011). */
export function errorFields(error: Error): ErrorFields {
  try {
    return readFields(error, MAX_CAUSES);
  } catch {
    return { type: 'Error', stack: [] };
  }
}

export const isErrorCode = (value: string) => SYSTEM_CODE.test(value) || SQLSTATE.test(value);
export const isErrorType = (value: string) => TYPE.test(value);
export const isStackText = (value: string) =>
  value.split('\n').every((line) => SAFE_FRAME.test(line) && LOCATION.test(line.split(' ')[0] ?? ''));
