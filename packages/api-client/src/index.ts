import type { BodyOf, operations, QueryOf, ResponseOf } from '@repo/contracts';
import { ROUTES } from './routes.ts';

type Operations = typeof operations;
export type OperationId = keyof Operations;
export type Answer<K extends OperationId> = ResponseOf<Operations[K]>;
export type Item<K extends OperationId> = Answer<K> extends { items: (infer T)[] } ? T : never;
export type Query<K extends OperationId> = QueryOf<Operations[K]>;
export type Body<K extends OperationId> = BodyOf<Operations[K]>;
export type Request<K extends OperationId> = {
  params?: Record<string, string>;
  query?: Partial<Record<string, string | number | boolean | null | undefined>>;
  body?: Body<K>;
};

type FieldError = { field: string; code: string; detail: string };

/** A refusal, as the API explains it (application/problem+json). */
export class ApiProblem extends Error {
  readonly status: number;
  readonly code: string;
  readonly traceId: string;
  readonly fields: FieldError[];

  constructor(
    status: number,
    body: { code?: string; detail?: string; title?: string; traceId?: string; errors?: FieldError[] },
  ) {
    super(body.detail || body.title || 'Something went wrong. Try again.');
    this.status = status;
    this.code = body.code ?? 'SYSTEM_INTERNAL_ERROR';
    this.traceId = body.traceId ?? '';
    this.fields = body.errors ?? [];
  }
}

export function urlOf<K extends OperationId>(id: K, { params, query }: Request<K> = {}): string {
  const path = ROUTES[id][1].replace(/\{(\w+)\}/g, (_, name: string) => encodeURIComponent(params?.[name] ?? ''));
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {}))
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value));
  return `/api${path}${search.size > 0 ? `?${search}` : ''}`;
}

type Options = { signal?: AbortSignal; key?: string; origin?: string; headers?: Record<string, string> };

export async function api<K extends OperationId>(
  id: K,
  request: Request<K> = {},
  { signal, key, origin = '', headers }: Options = {},
): Promise<Answer<K>> {
  const [method, , needsKey] = ROUTES[id];
  let response: Response;
  try {
    response = await fetch(origin + urlOf(id, request), {
      method,
      ...(signal && { signal }),
      headers: {
        ...(request.body !== undefined && { 'Content-Type': 'application/json' }),
        ...(needsKey && { 'Idempotency-Key': key ?? crypto.randomUUID() }),
        ...headers,
      },
      ...(request.body !== undefined && { body: JSON.stringify(request.body) }),
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiProblem(0, {
      code: 'NETWORK',
      detail: 'We can’t reach the server. Check your connection and try again.',
    });
  }
  if (response.status === 204) return undefined as Answer<K>;
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiProblem(response.status, body);
  return body as Answer<K>;
}

export const isProblem = (error: unknown): error is ApiProblem => error instanceof ApiProblem;
