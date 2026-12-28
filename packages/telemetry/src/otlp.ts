import type { Attributes, HrTime } from '@opentelemetry/api';
import { type ExportResult, ExportResultCode } from '@opentelemetry/core';
import type { ReadableSpan, SpanExporter } from '@opentelemetry/sdk-trace';
import { scrub, spanName, type Vocabulary } from './scrub.ts';

/** The instrumentation scope of every span, which the tracer and the exporter both name (R-OBS-003). */
export const SCOPE = '@repo/telemetry';
const REQUEST_TIMEOUT_MS = 3000;

const nanos = ([seconds, rest]: HrTime) => String(BigInt(seconds) * 1_000_000_000n + BigInt(rest));

function anyValue(value: unknown): object {
  if (typeof value === 'boolean') return { boolValue: value };
  if (typeof value === 'number') return Number.isInteger(value) ? { intValue: String(value) } : { doubleValue: value };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(anyValue) } };
  return { stringValue: String(value) };
}

const attributesOf = (vocabulary: Vocabulary, attributes: Attributes = {}) =>
  Object.entries(scrub(attributes, vocabulary))
    .filter(([, value]) => value !== null)
    .map(([key, value]) => ({ key, value: anyValue(value) }));

const wireSpan = (span: ReadableSpan, vocabulary: Vocabulary) => ({
  traceId: span.spanContext().traceId,
  spanId: span.spanContext().spanId,
  ...(span.parentSpanContext ? { parentSpanId: span.parentSpanContext.spanId } : {}),
  name: spanName(span.name, vocabulary),
  // OTLP numbers the kinds from 1, the API from 0 (https://github.com/open-telemetry/opentelemetry-proto, trace.proto)
  kind: span.kind + 1,
  startTimeUnixNano: nanos(span.startTime),
  endTimeUnixNano: nanos(span.endTime),
  attributes: attributesOf(vocabulary, span.attributes),
  events: span.events.map((event) => ({
    name: 'exception',
    timeUnixNano: nanos(event.time),
    attributes: attributesOf(vocabulary, event.attributes),
  })),
  links: span.links.map(({ context, attributes }) => ({
    traceId: context.traceId,
    spanId: context.spanId,
    attributes: attributesOf(vocabulary, attributes),
  })),
  status: { code: span.status.code },
});

/** Why a batch was not delivered: the collector's answer, or the error that prevented one. */
export type ExportFailure = { statusCode?: number; error?: unknown };

/**
 * Sends spans to the collector as OTLP JSON over HTTP, whose format is stable while the packages that send it are not
 * (ADR-0052). It is the one exit for spans, so the scrubber runs here. A batch that fails is dropped (R-OBS-006).
 */
export class OtlpJsonExporter implements SpanExporter {
  readonly #url: string;
  readonly #vocabulary: Vocabulary;
  readonly #onResult: (failure?: ExportFailure) => void;
  readonly #sending = new Set<Promise<void>>();

  constructor(url: string, vocabulary: Vocabulary, onResult: (failure?: ExportFailure) => void) {
    this.#url = url;
    this.#vocabulary = vocabulary;
    this.#onResult = onResult;
  }

  export(spans: ReadableSpan[], done: (result: ExportResult) => void): void {
    const sending = this.#deliver(spans, done).catch(() => undefined);
    this.#sending.add(sending);
    void sending.finally(() => this.#sending.delete(sending));
  }

  /** Waits for the batches being sent; each gives up by itself after REQUEST_TIMEOUT_MS (R-OPS-011). */
  async shutdown(): Promise<void> {
    await Promise.allSettled(this.#sending);
  }

  async #deliver(spans: ReadableSpan[], done: (result: ExportResult) => void): Promise<void> {
    let failure: ExportFailure | undefined;
    try {
      const statusCode = await this.#send(spans);
      if (statusCode < 200 || statusCode >= 300) failure = { statusCode };
    } catch (error) {
      failure = { error };
    }
    done({ code: failure ? ExportResultCode.FAILED : ExportResultCode.SUCCESS });
    this.#onResult(failure);
  }

  async #send(spans: ReadableSpan[]): Promise<number> {
    const [first] = spans;
    const body = JSON.stringify({
      resourceSpans: [
        {
          resource: {
            attributes: Object.entries(first?.resource.attributes ?? {}).map(([key, value]) => ({
              key,
              value: anyValue(value),
            })),
          },
          scopeSpans: [{ scope: { name: SCOPE }, spans: spans.map((span) => wireSpan(span, this.#vocabulary)) }],
        },
      ],
    });
    const response = await fetch(this.#url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
      redirect: 'manual',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    await response.body?.cancel().catch(() => undefined);
    return response.status;
  }
}
