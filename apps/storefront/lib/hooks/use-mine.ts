'use client';

import type { OperationId, Request } from '@repo/api-client';
import { useApi } from '@repo/api-client/react';
import { useEffect } from 'react';
import { signInAgain } from '@/lib/hooks/use-checkout';

/** Something of the account's from the API. A session that has run out goes to sign-in and comes back here. */
export function useMine<K extends OperationId>(id: K, request?: Request<K> | null, options?: { every?: number }) {
  const answer = useApi(id, request, options);
  const over = answer.problem?.status === 401;
  useEffect(() => {
    if (over) signInAgain();
  }, [over]);
  return answer;
}
