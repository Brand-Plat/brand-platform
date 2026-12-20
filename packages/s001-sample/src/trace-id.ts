// The trace id both arms put in the Trace-Id header and every problem's traceId (API_GUIDELINES.md "Tracing"; founder
// decision Q2, 2026-12-20: no OpenTelemetry SDK before packages/telemetry, T0-024, exists).
import { randomBytes } from 'node:crypto';

// W3C Trace Context `traceparent`: version-traceid-parentid-flags, lowercase hex; version ff and all-zero ids are invalid
const TRACEPARENT = /^([0-9a-f]{2})-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$/;
const ZERO_TRACE = '0'.repeat(32);
const ZERO_PARENT = '0'.repeat(16);

export const randomTraceId = (): string => randomBytes(16).toString('hex');

/** The trace-id of a valid incoming `traceparent` header, or a generated one. */
export function traceIdFrom(traceparent: string | undefined, generate: () => string = randomTraceId): string {
  const match = traceparent ? TRACEPARENT.exec(traceparent) : null;
  const [, version, traceId, parentId] = match ?? [];
  if (!traceId || version === 'ff' || traceId === ZERO_TRACE || parentId === ZERO_PARENT) return generate();
  return traceId;
}
