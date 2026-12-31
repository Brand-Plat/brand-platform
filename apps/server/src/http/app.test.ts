import { once } from 'node:events';
import { connect } from 'node:net';
import { operations } from '@repo/contracts';
import { describe, expect, it, vi } from 'vitest';
import { appWith, withoutChecks } from '../../test/run-http.ts';
import { route } from '../module.ts';

it('TM-024: a request has two minutes to arrive', () => {
  const { app } = appWith();

  expect(app.server.requestTimeout).toBe(120_000);
});

const until = (check: () => void) => vi.waitFor(check, { timeout: 4000 });

const GET = 'GET /api/me HTTP/1.1\r\nHost: x\r\n\r\n';
const offers = JSON.stringify({ offerIds: ['0193f5a5-0000-7a00-8b00-c0d0e0f01021'] });
const POST = `POST /api/offers:resolve HTTP/1.1\r\nHost: x\r\ncontent-type: application/json\r\ncontent-length: ${offers.length}\r\n\r\n${offers}`;

/** One connection with these requests in progress, each answered when the test says so (R-OPS-011). */
async function inProgress(texts: readonly string[], options: { allowHalfOpen?: boolean } = {}) {
  const answers = { getMe: [] as (() => void)[], resolveOffers: [] as (() => void)[] };
  const handler = (id: keyof typeof answers) =>
    route(withoutChecks(operations[id]), () => {
      const { promise, reject } = Promise.withResolvers<never>();
      answers[id].push(() => reject(new Error('the answer itself does not matter')));
      return promise;
    });
  const { app } = appWith(handler('getMe'), handler('resolveOffers'));
  const events: string[] = [];
  app.addHook('onSend', async () => void events.push('answered'));
  app.addHook('onClose', async () => void events.push('closed'));
  const left = once(app.server, 'connection').then(([socket]) => once(socket, 'close'));
  const address = await app.listen({ host: '127.0.0.1', port: 0 });
  const client = connect({ port: Number(new URL(address).port), host: '127.0.0.1', ...options });
  let received = '';
  client.on('data', (data) => (received += data));
  client.write(texts.join(''));
  await until(() => expect(answers.getMe.length + answers.resolveOffers.length).toBe(texts.length));
  const inOrder = texts.map((text) => answers[text === GET ? 'getMe' : 'resolveOffers'].shift());
  const answer = async (indexes: readonly number[]) => {
    for (const index of indexes) {
      const before = events.length;
      inOrder[index]?.();
      await until(() => expect(events.length).toBeGreaterThan(before));
    }
  };
  const stop = async () => {
    const stopped = app.close();
    await until(() => expect(app.server.listening).toBe(false));
    return { stopped };
  };
  const count = (text: RegExp) => received.match(text)?.length ?? 0;
  return { client, left, answer, stop, count, events };
}

describe('R-OPS-011: a stop refuses new connections and answers every request in progress on an open one', () => {
  it.each([
    { title: 'the only one', texts: [GET], before: [], during: [0], told: 1 },
    { title: 'two, in order', texts: [GET, GET], before: [], during: [0, 1], told: 1 },
    { title: 'two, the second first', texts: [GET, GET], before: [], during: [1, 0], told: 0 },
    { title: 'one behind an answered one', texts: [GET, GET], before: [0], during: [1], told: 1 },
    { title: 'one before an answered one', texts: [GET, GET], before: [1], during: [0], told: 0 },
    { title: 'one with a body first', texts: [POST, GET], before: [], during: [0, 1], told: 1 },
    { title: 'one with a body first, answered last', texts: [POST, GET], before: [], during: [1, 0], told: 0 },
  ])('$title', async ({ texts, before, during, told }) => {
    const { client, answer, stop, count, events } = await inProgress(texts);
    const ended = once(client, 'close');
    await answer(before);
    const { stopped } = await stop();
    await answer(during);
    await Promise.all([stopped, ended]);

    expect(events).toEqual([...texts.map(() => 'answered'), 'closed']);
    expect(count(/HTTP\/1\.1 500/g)).toBe(texts.length);
    // the last answer written tells the client that the connection closes (https://www.rfc-editor.org/rfc/rfc9112#section-9.6)
    expect(count(/connection: close/gi)).toBe(told);
  });

  it('a client that keeps its side open does not hold the stop', async () => {
    const { client, answer, stop, count } = await inProgress([GET, GET], { allowHalfOpen: true });
    await answer([1]);
    const { stopped } = await stop();
    await answer([0]);
    await stopped;
    await until(() => expect(count(/HTTP\/1\.1 500/g)).toBe(2));
    client.destroy();
  });

  it('a handler whose client has left ends before the resources close', async () => {
    const { client, left, answer, stop, events } = await inProgress([GET]);
    client.destroy();
    await left;
    const { stopped } = await stop();
    await new Promise(setImmediate);

    await answer([0]);
    await stopped;

    expect(events).toEqual(['answered', 'closed']);
  });
});
