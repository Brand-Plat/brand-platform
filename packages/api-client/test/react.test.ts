import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  type Acting,
  forgetAll,
  type ListReading,
  onSignedOut,
  type Reading,
  refreshAll,
  useAction,
  useApi,
  useList,
} from '../src/react.ts';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Waiting = {
  url: string;
  key: string | undefined;
  answer: (body: unknown, status?: number) => Promise<void>;
  lose: () => Promise<void>;
};
let asked: Waiting[] = [];
const roots: Root[] = [];

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-25T09:00:00Z') });
  asked = [];
  vi.stubGlobal(
    'fetch',
    (url: string, init: { headers: Record<string, string> }) =>
      new Promise<Response>((resolve, reject) => {
        asked.push({
          url,
          key: init.headers['Idempotency-Key'],
          answer: (body, status = 200) => act(async () => resolve(Response.json(body, { status }))),
          lose: () => act(async () => reject(new TypeError('Failed to fetch'))),
        });
      }),
  );
});
afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  forgetAll();
  vi.useRealTimers();
});

function using<T, P>(hook: (props: P) => T, props: NoInfer<P>) {
  const seen: { now: T } = { now: undefined as T };
  const screen = ({ given }: { given: P }) => {
    seen.now = hook(given);
    return null;
  };
  const root = createRoot(document.createElement('div'));
  roots.push(root);
  const render = (given: P) => act(() => root.render(createElement(screen, { given })));
  render(props);
  return Object.assign(seen, { render, leave: () => act(() => root.unmount()) });
}

function question(n: number): Waiting {
  const found = asked[n];
  if (!found) throw new Error(`The server was asked ${asked.length} times.`);
  return found;
}

function listening() {
  const heard = { times: 0, stop: () => {} };
  heard.stop = onSignedOut(() => {
    heard.times += 1;
  });
  return heard;
}

const page = (...names: string[]) => ({ items: names.map((name) => ({ name })), nextCursor: null });
const useStaff = (status: 'ACTIVE' | 'DISABLED' | null): Reading<unknown> =>
  useApi('listStaffUsers', status === null ? null : { query: { status } });

describe('reading one answer', () => {
  test('is loading, then has its data', async () => {
    const screen = using(useStaff, 'ACTIVE');
    expect(screen.now.loading).toBe(true);
    await question(0).answer(page('Hanna'));
    expect(screen.now).toMatchObject({ loading: false, data: page('Hanna'), problem: undefined });
  });
  test('waits while there is nothing to ask', () => {
    using(useStaff, null);
    expect(asked).toHaveLength(0);
  });
  test('two screens share one answer', async () => {
    const first = using(useStaff, 'ACTIVE');
    await question(0).answer(page('Hanna'));
    const second = using(useStaff, 'ACTIVE');
    expect(asked).toHaveLength(1);
    expect(second.now.data).toEqual(first.now.data);
  });
  test('keeps the last answer in view while the next one loads', async () => {
    const screen = using(useStaff, 'ACTIVE');
    await question(0).answer(page('Hanna'));
    screen.render('DISABLED');
    expect(screen.now).toMatchObject({ loading: true, data: page('Hanna') });
    await question(1).answer(page('Dawit'));
    expect(screen.now.data).toEqual(page('Dawit'));
  });
  test('a slow old answer never replaces a newer one', async () => {
    const screen = using(useStaff, 'ACTIVE');
    act(() => screen.now.refresh());
    await question(1).answer(page('New'));
    await question(0).answer(page('Old'));
    expect(screen.now.data).toEqual(page('New'));
  });
});

describe('an answer that changes or fails', () => {
  test('says why it was refused', async () => {
    const screen = using(useStaff, 'ACTIVE');
    await question(0).answer({ code: 'AUTH_FORBIDDEN', detail: 'Not for you.' }, 403);
    expect(screen.now.problem).toMatchObject({ status: 403, message: 'Not for you.' });
  });
  test('tells the app when the session has ended', async () => {
    const signedOut = listening();
    using(useStaff, 'ACTIVE');
    await question(0).answer({}, 401);
    signedOut.stop();
    expect(signedOut.times).toBe(1);
  });
  test('no longer tells an app that stopped listening', async () => {
    const signedOut = listening();
    signedOut.stop();
    using(useStaff, 'ACTIVE');
    await question(0).answer({}, 401);
    expect(signedOut.times).toBe(0);
  });
  test('asks again by itself while the page is in view', () => {
    using(() => useApi('listStaffUsers', {}, { every: 5000 }), undefined);
    act(() => void vi.advanceTimersByTime(5000));
    expect(asked).toHaveLength(2);
  });
  test('does not ask again while the page is hidden', () => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    using(() => useApi('listStaffUsers', {}, { every: 5000 }), undefined);
    act(() => void vi.advanceTimersByTime(5000));
    expect(asked).toHaveLength(1);
  });
  test('refreshing asks for what is on screen and forgets the rest', async () => {
    const gone = using(useStaff, 'DISABLED');
    await question(0).answer(page('Dawit'));
    gone.leave();
    using(useStaff, 'ACTIVE');
    await question(1).answer(page('Hanna'));
    act(() => refreshAll());
    expect(asked.slice(2).map((q) => q.url)).toEqual(['/api/staff-users?status=ACTIVE']);
  });
});

describe('reading a list in pages', () => {
  const useNames = (): ListReading<unknown> => useList('listStaffUsers', {}, { limit: 2 });
  const firstPage = { ...page('A', 'B'), nextCursor: 'after-b' };
  test('says when there is another page', async () => {
    const screen = using(useNames, undefined);
    await question(0).answer(firstPage);
    expect(screen.now).toMatchObject({ items: [{ name: 'A' }, { name: 'B' }], hasMore: true });
  });
  test('keeps the first page in view while the next one loads', async () => {
    const screen = using(useNames, undefined);
    await question(0).answer(firstPage);
    act(() => screen.now.more());
    expect(screen.now.items).toHaveLength(2);
  });
  test('adds the next page to the first', async () => {
    const screen = using(useNames, undefined);
    await question(0).answer(firstPage);
    act(() => screen.now.more());
    await question(1).answer(firstPage);
    await question(2).answer(page('C'));
    expect(question(2).url).toBe('/api/staff-users?limit=2&cursor=after-b');
    expect(screen.now).toMatchObject({ items: [{ name: 'A' }, { name: 'B' }, { name: 'C' }], hasMore: false });
  });
  test('can be asked again', async () => {
    const screen = using(useNames, undefined);
    await question(0).answer(page('A'));
    act(() => screen.now.refresh());
    await question(1).answer(page('B'));
    expect(screen.now.items).toEqual([{ name: 'B' }]);
  });
});

const useInvite = (): Acting<'inviteStaffUser'> => useAction('inviteStaffUser');
const hanna = { body: { name: 'Hanna', email: 'hanna@example.com', roleIds: [] } };
const send = (screen: { now: Acting<'inviteStaffUser'> }) => {
  const result: { value?: unknown } = {};
  act(() => void screen.now.run(hanna).then((value) => Object.assign(result, { value })));
  return result;
};

describe('making a change', () => {
  test('is busy while it is being made', () => {
    const screen = using(useInvite, undefined);
    send(screen);
    expect(screen.now.busy).toBe(true);
  });
  test('gives the answer when it is done', async () => {
    const screen = using(useInvite, undefined);
    const result = send(screen);
    await question(0).answer({ staffId: '1' });
    expect(result.value).toEqual({ staffId: '1' });
    expect(screen.now.busy).toBe(false);
  });
  test('asks again for everything on screen when it is done', async () => {
    const list = using(useStaff, 'ACTIVE');
    await question(0).answer(page());
    send(using(useInvite, undefined));
    await question(1).answer({ staffId: '1' });
    await question(2).answer(page('Hanna'));
    expect(list.now.data).toEqual(page('Hanna'));
  });
});

describe('making a change again', () => {
  test('sent again after a lost connection it keeps its key, so it counts once', async () => {
    const screen = using(useInvite, undefined);
    send(screen);
    await question(0).lose();
    send(screen);
    expect(question(1).key).toBe(question(0).key);
  });
  test('says why it was refused', async () => {
    const screen = using(useInvite, undefined);
    send(screen);
    await question(0).answer({ code: 'CONFLICT_DUPLICATE' }, 409);
    expect(screen.now.problem?.status).toBe(409);
  });
  test('a refusal can be put away', async () => {
    const screen = using(useInvite, undefined);
    send(screen);
    await question(0).answer({ code: 'CONFLICT_DUPLICATE' }, 409);
    act(() => screen.now.clear());
    expect(screen.now).toMatchObject({ busy: false, problem: undefined });
  });
  test('after a refusal a new press is a new request', async () => {
    const screen = using(useInvite, undefined);
    send(screen);
    await question(0).answer({ code: 'CONFLICT_DUPLICATE' }, 409);
    send(screen);
    expect(question(1).key).not.toBe(question(0).key);
  });
  test('tells the app when the session has ended', async () => {
    const signedOut = listening();
    send(using(useInvite, undefined));
    await question(0).answer({}, 401);
    signedOut.stop();
    expect(signedOut.times).toBe(1);
  });
});
