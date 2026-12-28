import { type ExportResult, ExportResultCode } from '@opentelemetry/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OtlpJsonExporter } from './otlp.ts';

describe('a report of a batch that throws', () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ['delivered', 200, ExportResultCode.SUCCESS],
    ['refused', 503, ExportResultCode.FAILED],
  ])('still answers for a %s batch and rejects nothing (R-OBS-006)', async (_, status, code) => {
    vi.stubGlobal('fetch', async () => new Response(null, { status }));
    const exporter = new OtlpJsonExporter('http://127.0.0.1:4318/v1/traces', new Set(), () => {
      throw new Error('the log is gone');
    });
    const result = await new Promise<ExportResult>((resolve) => exporter.export([], resolve));
    expect(result.code).toBe(code);
    await expect(exporter.shutdown()).resolves.toBeUndefined();
  });
});
