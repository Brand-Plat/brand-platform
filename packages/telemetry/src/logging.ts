import { context, createContextKey, trace } from '@opentelemetry/api';
import pino from 'pino';
import { scrub, type Vocabulary } from './scrub.ts';
import { StandardOutput } from './standard-output.ts';

/** Where the id of the request being served travels, from its span to every log line inside it. */
export const REQUEST_ID = createContextKey('request id');

/** One log line: its event name and named fields. There is no message, because free text is removed (R-SEC-010). */
export type LogEntry = { event: string; [field: string]: unknown };
export type Level = 'debug' | 'info' | 'warn' | 'error' | 'fatal';
export type Logger = Record<Level, (entry: LogEntry) => void>;
export type Destination = { write(line: string): void };

let standardOutput: StandardOutput | undefined;

/** The process's log, on standard output unless a destination is given (docs/architecture/OBSERVABILITY.md). */
export function openLog(level: Level = 'info', destination?: Destination) {
  const settings: pino.LoggerOptions = {
    base: null,
    level,
    timestamp: () => `,"ts":"${new Date().toISOString()}"`,
    formatters: { level: (label) => ({ level: label }) },
  };
  standardOutput ??= destination ? undefined : new StandardOutput();
  return pino(settings, destination ?? standardOutput);
}

/** What the lines of one process share: `base` holds the fields each has (OBSERVABILITY.md, logging rules). */
export type Log = { sink: pino.Logger; base: object; vocabulary: Vocabulary };

export function loggerFor({ sink, base, vocabulary }: Log, module: string): Logger {
  const required = () => ({
    ...base,
    module,
    traceId: trace.getActiveSpan()?.spanContext().traceId ?? null,
    ...scrub({ requestId: context.active().getValue(REQUEST_ID) ?? null }, vocabulary),
  });
  const reportLost = (error: unknown) => {
    try {
      sink.error({ event: 'telemetry.log.failed', ...scrub({ error }, vocabulary), ...required() });
    } catch {
      // the log itself cannot be written, and its caller must not pay for that (R-OBS-006)
    }
  };
  const write = (level: Level) => (entry: LogEntry) => {
    try {
      const { level: _level, ts: _ts, ...fields } = scrub(entry, vocabulary);
      sink[level]({ ...fields, ...required() });
    } catch (error) {
      reportLost(error);
    }
  };
  return {
    debug: write('debug'),
    info: write('info'),
    warn: write('warn'),
    error: write('error'),
    fatal: write('fatal'),
  };
}
