import { type Destination, type Level, type Logger, loggerFor, openLog } from './logging.ts';
import { type ActiveSpan, activeTraceparent, openTracing, runInSpan, type SpanOptions } from './tracing.ts';

export type TelemetryOptions = {
  service: string;
  env: string;
  releaseId: string;
  /** The collector's OTLP/HTTP traces address. Without one, spans exist and join traces but are not sent (R-OBS-006). */
  collectorUrl?: string;
  level?: Level;
  destination?: Destination;
};

export type Telemetry = {
  logger(module: string): Logger;
  /** Runs the work inside a span, which records its duration and the type of an error it throws (R-OBS-003). */
  span<T>(name: string, options: SpanOptions, work: (span: ActiveSpan) => Promise<T>): Promise<T>;
  /** The active span as a W3C `traceparent`, for `core.outbox.trace_parent`; null when no span is active (docs/architecture/EVENTS.md). */
  traceparent(): string | null;
  /** Sends the spans that are waiting, for a few seconds at most (R-OBS-006). */
  stop(): Promise<void>;
};

/** Starts logging and tracing for one process. Nothing it returns throws because telemetry failed (R-OBS-006). */
export function startTelemetry(options: TelemetryOptions): Telemetry {
  const { service, env, releaseId } = options;
  const sink = openLog(options.level, options.destination);
  const logger = (module: string) => loggerFor(sink, { service, env, releaseId }, module);
  const log = logger('telemetry');
  let failing = false;
  const resource = { 'service.name': service, 'service.version': releaseId, 'deployment.environment.name': env };
  const { tracer, stop } = openTracing(resource, options.collectorUrl, (failure) => {
    if (failure && !failing) log.warn({ event: 'telemetry.export.failed', failure });
    failing = failure !== undefined;
  });

  return {
    logger,
    span: (name, spanOptions, work) => runInSpan(tracer, name, spanOptions, work),
    traceparent: activeTraceparent,
    stop,
  };
}
