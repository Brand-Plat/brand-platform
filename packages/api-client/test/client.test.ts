import { operations } from '@repo/contracts';
import { describe, expect, test, vi } from 'vitest';
import { ApiProblem, api, isProblem, urlOf } from '../src/index.ts';
import { ROUTES } from '../src/routes.ts';

type Sent = { url: string; method: string; headers: Record<string, string>; body: unknown };

function serve(...answers: (Response | Error)[]) {
  const sent: Sent[] = [];
  vi.stubGlobal(
    'fetch',
    async (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => {
      sent.push({ url, method: init.method, headers: init.headers, body: init.body && JSON.parse(init.body) });
      const answer = answers.shift() ?? Response.json({});
      if (answer instanceof Error) throw answer;
      return answer;
    },
  );
  return sent;
}

const refusal = async (doing: Promise<unknown>) => {
  const error = await doing.then(
    () => undefined,
    (e: unknown) => e,
  );
  if (!isProblem(error)) throw new Error('It was not refused.');
  return error;
};

describe('addresses', () => {
  test('puts names into the path safely', () => {
    expect(urlOf('updateStaffUser', { params: { staffId: 'a/b c' } })).toBe('/api/staff-users/a%2Fb%20c');
  });
  test('leaves out what was not chosen, and keeps no and zero', () => {
    expect(urlOf('listStaffUsers', { query: { a: '', b: null, c: undefined, d: 0, e: false } })).toBe(
      '/api/staff-users?d=0&e=false',
    );
  });
  test('the list of routes says what the contracts say', () => {
    const expected = Object.values(operations).map((o) => [o.id, o.method, o.path, o.idempotencyKey]);
    const listed = Object.entries(ROUTES).map(([id, [method, path, needsKey]]) => [id, method, path, !!needsKey]);
    expect(new Set(listed.map(String))).toEqual(new Set(expected.map(String)));
  });
});

describe('calling the API', () => {
  const invite = { body: { name: 'Hanna', email: 'hanna@example.com', roleIds: [] } };
  test('a change is sent as JSON with a key that makes a repeat count once', async () => {
    const sent = serve(Response.json({ staffId: '1' }));
    await expect(api('inviteStaffUser', invite, { key: 'same' })).resolves.toEqual({ staffId: '1' });
    expect(sent).toEqual([
      {
        url: '/api/staff-users',
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': 'same' },
        body: invite.body,
      },
    ]);
  });
  test('a reading has no key and no body', async () => {
    const sent = serve();
    await api('listStaffUsers', {}, { origin: 'http://localhost:4100', headers: { accept: 'text/plain' } });
    expect(sent[0]).toEqual({
      url: 'http://localhost:4100/api/staff-users',
      method: 'GET',
      headers: { accept: 'text/plain' },
      body: undefined,
    });
  });
  test('an empty answer is undefined', async () => {
    serve(new Response(null, { status: 204 }));
    await expect(api('listStaffUsers')).resolves.toBeUndefined();
  });
  test('a refusal carries the reason, the reference and the fields', async () => {
    const errors = [{ field: 'email', code: 'TAKEN', detail: 'Already used.' }];
    serve(
      Response.json({ code: 'CONFLICT_DUPLICATE', detail: 'Already there.', traceId: 't1', errors }, { status: 409 }),
    );
    await expect(refusal(api('inviteStaffUser', invite))).resolves.toMatchObject({
      status: 409,
      code: 'CONFLICT_DUPLICATE',
      message: 'Already there.',
      traceId: 't1',
      fields: errors,
    });
  });
  test('an answer nobody can read is still a refusal in plain words', async () => {
    serve(new Response('<html>', { status: 502 }));
    await expect(refusal(api('listStaffUsers'))).resolves.toMatchObject({
      status: 502,
      code: 'SYSTEM_INTERNAL_ERROR',
      message: 'Something went wrong. Try again.',
    });
  });
  test('no connection is told apart from a refusal', async () => {
    serve(new TypeError('Failed to fetch'));
    await expect(refusal(api('listStaffUsers'))).resolves.toMatchObject({ status: 0, code: 'NETWORK' });
  });
  test('a call the screen stopped itself is not a problem to show', async () => {
    const stop = new AbortController();
    stop.abort();
    serve(new DOMException('Stopped', 'AbortError'));
    await expect(api('listStaffUsers', {}, { signal: stop.signal })).rejects.not.toBeInstanceOf(ApiProblem);
  });
});
