import { describe, expect, it } from 'vitest';
import { traceIdFrom } from './trace-id.js';

const generated = () => 'ffffffffffffffffffffffffffffffff';

describe('traceIdFrom', () => {
  it('S-001 AC-8 an incoming traceparent trace-id is reused', () => {
    expect(traceIdFrom('00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01', generated)).toBe(
      '0af7651916cd43dd8448eb211c80319c',
    );
  });

  it('S-001 AC-8 an invalid traceparent gets a generated id', () => {
    expect(traceIdFrom(undefined, generated)).toBe(generated());
    expect(traceIdFrom('garbage', generated)).toBe(generated());
    expect(traceIdFrom('00-00000000000000000000000000000000-b7ad6b7169203331-01', generated)).toBe(generated());
    expect(traceIdFrom('ff-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01', generated)).toBe(generated());
    // an all-zero parent-id is invalid too (W3C Trace Context, parent-id)
    expect(traceIdFrom('00-0af7651916cd43dd8448eb211c80319c-0000000000000000-01', generated)).toBe(generated());
    expect(traceIdFrom('00-0AF7651916CD43DD8448EB211C80319C-b7ad6b7169203331-01', generated)).toBe(generated());
  });
});
