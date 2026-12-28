import {
  type Attributes,
  type Context,
  context,
  isSpanContextValid,
  ROOT_CONTEXT,
  type Span,
  type SpanContext,
  SpanKind,
  SpanStatusCode,
  type Tracer,
  trace,
} from '@opentelemetry/api';
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks';
import { parseTraceParent } from '@opentelemetry/core';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { AlwaysOnSampler, BatchSpanProcessor, TracerProvider } from '@opentelemetry/sdk-trace';
import { errorFields } from './error-fields.ts';
import { REQUEST_ID } from './logging.ts';
import { type ExportFailure, OtlpJsonExporter } from './otlp.ts';
import type { Vocabulary } from './scrub.ts';

const kinds = {
  internal: SpanKind.INTERNAL,
  server: SpanKind.SERVER,
  client: SpanKind.CLIENT,
  producer: SpanKind.PRODUCER,
  consumer: SpanKind.CONSUMER,
} as const;

export type SpanOptions = {
  kind?: keyof typeof kinds;
  attributes?: Attributes;
  requestId?: string;
  /** The `traceparent` of the span this one continues, such as `core.outbox.trace_parent` (docs/architecture/EVENTS.md). */
  parent?: string | null;
  /** The `traceparent` of each item a batch handles (docs/architecture/EVENTS.md). */
  links?: readonly (string | null)[];
};
export type ActiveSpan = { set(attributes: Attributes): void };

export function openTracing(
  resource: Attributes,
  collectorUrl: string | undefined,
  vocabulary: Vocabulary,
  onResult: (failure?: ExportFailure) => void,
) {
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  const exporter = collectorUrl ? new OtlpJsonExporter(collectorUrl, vocabulary, onResult) : undefined;
  const provider = new TracerProvider({
    sampler: new AlwaysOnSampler(),
    resource: resourceFromAttributes(resource),
    spanProcessors: exporter ? [new BatchSpanProcessor({ exporter })] : [],
  });
  return { tracer: provider.getTracer('@repo/telemetry'), stop: () => provider.shutdown().catch(() => undefined) };
}

function spanContextOf(traceparent: string | null | undefined): SpanContext | undefined {
  const parsed = traceparent ? parseTraceParent(traceparent) : null;
  return parsed && isSpanContextValid(parsed) ? { ...parsed, isRemote: true } : undefined;
}

function contextAbove(parent: string | null | undefined): Context {
  if (parent === undefined) return context.active();
  const from = spanContextOf(parent);
  return from ? trace.setSpanContext(ROOT_CONTEXT, from) : ROOT_CONTEXT;
}

function recordFailure(span: Span, error: unknown): void {
  span.setStatus({ code: SpanStatusCode.ERROR });
  if (!(error instanceof Error)) return;
  const { type, code, stack, cause } = errorFields(error);
  span.addEvent('exception', {
    'exception.type': type,
    ...(code ? { 'exception.code': code } : {}),
    ...(stack.length > 0 ? { 'exception.stacktrace': stack.join('\n') } : {}),
    ...(cause ? { 'exception.cause.type': cause.type } : {}),
    ...(cause?.code ? { 'exception.cause.code': cause.code } : {}),
  });
}

export async function runInSpan<T>(
  tracer: Tracer,
  name: string,
  { kind = 'internal', attributes = {}, requestId, parent, links = [] }: SpanOptions,
  work: (span: ActiveSpan) => Promise<T>,
): Promise<T> {
  const above = contextAbove(parent);
  const linked = links.flatMap((link) => spanContextOf(link) ?? []).map((item) => ({ context: item }));
  const span = tracer.startSpan(
    name,
    { kind: kinds[kind], attributes: { ...attributes, ...(requestId ? { requestId } : {}) }, links: linked },
    above,
  );
  const inside = trace.setSpan(requestId ? above.setValue(REQUEST_ID, requestId) : above, span);
  try {
    return await context.with(inside, () => work({ set: (more) => void span.setAttributes(more) }));
  } catch (error) {
    recordFailure(span, error);
    throw error;
  } finally {
    span.end();
  }
}

export function activeTraceparent(): string | null {
  const active = trace.getActiveSpan()?.spanContext();
  return active ? `00-${active.traceId}-${active.spanId}-${active.traceFlags.toString(16).padStart(2, '0')}` : null;
}
