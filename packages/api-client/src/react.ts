'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { type Answer, ApiProblem, api, type Item, isProblem, type OperationId, type Request, urlOf } from './index.ts';
import { ROUTES } from './routes.ts';

type Entry = { data?: unknown; problem?: ApiProblem; loading: boolean; at: number };
const EMPTY: Entry = { loading: true, at: 0 };
const entries = new Map<string, Entry>();
const listeners = new Map<string, Set<() => void>>();
const loaders = new Map<string, () => Promise<unknown>>();

const put = (key: string, entry: Entry) => {
  entries.set(key, entry);
  for (const tell of listeners.get(key) ?? []) tell();
};

const turns = new Map<string, number>();

async function load(key: string) {
  const loader = loaders.get(key);
  if (!loader) return;
  const turn = (turns.get(key) ?? 0) + 1;
  turns.set(key, turn);
  put(key, { ...(entries.get(key) ?? EMPTY), loading: true });
  try {
    const data = await loader();
    if (turns.get(key) === turn) put(key, { data, loading: false, at: Date.now() });
  } catch (error) {
    if (turns.get(key) !== turn) return;
    const problem = isProblem(error) ? error : new ApiProblem(0, {});
    if (problem.status === 401) for (const tell of signedOut) tell();
    put(key, { ...entries.get(key), problem, loading: false, at: Date.now() });
  }
}

const signedOut = new Set<() => void>();
/** Tells when the session has ended. */
export const onSignedOut = (tell: () => void) => {
  signedOut.add(tell);
  return () => void signedOut.delete(tell);
};

/** Asks again for everything on screen, and forgets the rest. */
export function refreshAll() {
  for (const key of [...entries.keys()]) {
    if (listeners.get(key)?.size) void load(key);
    else entries.delete(key);
  }
}
export function forgetAll() {
  entries.clear();
}

function useEntry(key: string | null, loader: () => Promise<unknown>, every?: number): Entry {
  const subscribe = useCallback(
    (tell: () => void) => {
      if (!key) return () => {};
      const set = listeners.get(key) ?? new Set();
      listeners.set(key, set.add(tell));
      return () => void set.delete(tell);
    },
    [key],
  );
  const read = () => (key ? (entries.get(key) ?? EMPTY) : EMPTY);
  const entry = useSyncExternalStore(subscribe, read, () => EMPTY);
  const latest = useRef(loader);
  useEffect(() => {
    latest.current = loader;
  });
  useEffect(() => {
    if (!key) return;
    loaders.set(key, () => latest.current());
    if (Date.now() - (entries.get(key)?.at ?? 0) > 2000) void load(key);
    if (!every) return;
    const timer = setInterval(() => document.visibilityState === 'visible' && void load(key), every);
    return () => clearInterval(timer);
  }, [key, every]);
  return entry;
}

export type Reading<T> = {
  data: T | undefined;
  problem: ApiProblem | undefined;
  loading: boolean;
  refresh: () => void;
};

/** One answer. While a new address loads, the last answer stays (`loading` says so). Pass null to wait. */
export function useApi<K extends OperationId>(
  id: K,
  request: Request<K> | null = {},
  { every }: { every?: number } = {},
): Reading<Answer<K>> {
  const key = request ? urlOf(id, request) : null;
  const entry = useEntry(key, () => api(id, request ?? {}), every);
  const last = useRef<unknown>(undefined);
  useEffect(() => {
    if (entry.data !== undefined) last.current = entry.data;
  }, [entry.data]);
  const refresh = useCallback(() => void (key && load(key)), [key]);
  return {
    data: (entry.data ?? (entry.loading ? last.current : undefined)) as Answer<K> | undefined,
    problem: entry.problem,
    loading: entry.loading,
    refresh,
  };
}

export type ListReading<T> = {
  items: T[] | undefined;
  problem: ApiProblem | undefined;
  loading: boolean;
  hasMore: boolean;
  more: () => void;
  refresh: () => void;
};

/** A list that comes in pages: `more` adds the next one. */
export function useList<K extends OperationId>(
  id: K,
  request: Request<K> = {},
  { limit = 50, every }: { limit?: number; every?: number } = {},
): ListReading<Item<K>> {
  const base = urlOf(id, { ...request, query: { ...request.query } });
  const [size, setSize] = useState({ base, pages: 1 });
  const pages = size.base === base ? size.pages : 1;
  const loader = async () => {
    const items: unknown[] = [];
    let cursor: string | null | undefined;
    for (let i = 0; i < pages; i++) {
      const answer = (await api(id, {
        ...request,
        query: { ...request.query, ...(ROUTES[id][3] && { limit, cursor }) },
      })) as { items: unknown[]; nextCursor?: string | null };
      items.push(...answer.items);
      cursor = answer.nextCursor;
      if (!cursor) break;
    }
    return { items, more: !!cursor };
  };
  const entry = useEntry(`${base}#${pages}`, loader, every);
  const last = useRef<{ base: string; data: unknown }>(undefined);
  useEffect(() => {
    if (entry.data !== undefined) last.current = { base, data: entry.data };
  }, [entry.data, base]);
  const data = (entry.data ?? (entry.loading ? last.current?.data : undefined)) as
    | { items: Item<K>[]; more: boolean }
    | undefined;
  const more = useCallback(() => setSize({ base, pages: pages + 1 }), [base, pages]);
  const refresh = useCallback(() => void load(`${base}#${pages}`), [base, pages]);
  return {
    items: data?.items,
    problem: entry.problem,
    loading: entry.loading,
    hasMore: data?.more ?? false,
    more,
    refresh,
  };
}

export type Acting<K extends OperationId> = {
  run: (request: Request<K>) => Promise<Answer<K> | undefined>;
  busy: boolean;
  problem: ApiProblem | undefined;
  clear: () => void;
};

function refusalOf(error: unknown): ApiProblem {
  const problem = isProblem(error) ? error : new ApiProblem(0, {});
  if (problem.status === 401) for (const tell of signedOut) tell();
  return problem;
}

/** A change. It answers undefined when it was refused; `problem` then says why. */
export function useAction<K extends OperationId>(id: K): Acting<K> {
  const [state, setState] = useState<{ busy: boolean; problem?: ApiProblem }>({ busy: false });
  const key = useRef<{ print: string; key: string } | null>(null);
  const run = useCallback(
    async (request: Request<K>) => {
      const print = JSON.stringify(request);
      if (key.current?.print !== print) key.current = { print, key: crypto.randomUUID() };
      setState({ busy: true });
      try {
        const answer = await api(id, request, { key: key.current.key });
        key.current = null;
        setState({ busy: false });
        refreshAll();
        return answer ?? ({} as Answer<K>);
      } catch (error) {
        const problem = refusalOf(error);
        if (problem.status !== 0) key.current = null;
        setState({ busy: false, problem });
        return undefined;
      }
    },
    [id],
  );
  const clear = useCallback(() => setState({ busy: false }), []);
  return useMemo(() => ({ run, clear, busy: state.busy, problem: state.problem }), [run, clear, state]);
}
