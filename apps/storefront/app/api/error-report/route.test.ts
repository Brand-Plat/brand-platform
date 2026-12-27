import { ReadableStream } from 'node:stream/web';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const JSON_TYPE = { 'content-type': 'application/json' };
const GOOD = JSON.stringify({ digest: '510605117', path: '/cart' });
const report = (body: BodyInit = GOOD, headers: Record<string, string> = JSON_TYPE) =>
  new Request('https://www.brand.example/api/error-report', {
    method: 'POST',
    body,
    headers,
    duplex: 'half',
  } as RequestInit);

describe('POST /api/error-report', () => {
  let post: (request: Request) => Promise<Response>;
  let written: string[];
  const statusOf = async (request: Request) => (await post(request)).status;

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.resetModules();
    written = [];
    vi.stubGlobal('console', { ...console, info: (line: string) => written.push(line) });
    ({ POST: post } = await import('./route'));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('writes one line for a report', async () => {
    expect(await statusOf(report())).toBe(204);
    expect(written).toEqual(['error report: 510605117 on /cart']);
  });

  it('hides a long number in the path, which could be a phone number', async () => {
    expect(await statusOf(report('{"path":"/myaccount/0911000000/x"}'))).toBe(204);
    expect(written).toEqual(['error report: no digest on /myaccount/***/x']);
  });

  it('takes JSON only, which another site cannot send without asking first', async () => {
    expect(await statusOf(report(GOOD, { 'content-type': 'text/plain' }))).toBe(415);
    expect(written).toEqual([]);
  });

  it('stops reading a body that is too large', async () => {
    const chunks = Array.from({ length: 100 }, () => new Uint8Array(1024)).values();
    expect(await statusOf(report(ReadableStream.from(chunks) as BodyInit))).toBe(413);
    expect([...chunks].length).toBeGreaterThan(90);
  });

  it.each(['not json', 'null', '{"path":"/a?phone=1"}', '{"path":"/a","digest":"a b"}', '{"path":"/a\\nfake line"}'])(
    'refuses %s',
    async (body) => {
      expect(await statusOf(report(body))).toBe(400);
      expect(written).toEqual([]);
    },
  );

  it('writes at most thirty a minute, then takes them again', async () => {
    await Promise.all(Array.from({ length: 30 }, () => post(report())));
    expect(await statusOf(report())).toBe(429);
    expect(written).toHaveLength(30);
    vi.advanceTimersByTime(60_000);
    expect(await statusOf(report())).toBe(204);
  });
});
