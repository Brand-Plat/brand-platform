'use client';

import { useSearchParams } from 'next/navigation';

/** The id in "?order=…", "?return=…" or "?case=…": which one of a list an account page shows. */
export const useQueryId = (key: 'order' | 'return' | 'case') => useSearchParams().get(key);
export const useOrderId = () => useQueryId('order');
