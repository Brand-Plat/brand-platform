import 'server-only';

import { type Answer, api, type OperationId, type Request } from '@repo/api-client';
import { cookies } from 'next/headers';

const ORIGIN = process.env.API_ORIGIN ?? 'http://127.0.0.1:4100';
const WAIT_MS = 5000;

/** Asks the API from the server, as the visitor whose page is being made (their cookies go along). */
export async function apiAsVisitor<K extends OperationId>(id: K, request: Request<K> = {}): Promise<Answer<K>> {
  return api(id, request, {
    origin: ORIGIN,
    signal: AbortSignal.timeout(WAIT_MS),
    headers: { cookie: (await cookies()).toString() },
  });
}

/** Asks the API from the server for something that is the same for everyone. */
export const apiForAll = <K extends OperationId>(id: K, request: Request<K> = {}): Promise<Answer<K>> =>
  api(id, request, { origin: ORIGIN, signal: AbortSignal.timeout(WAIT_MS) });
