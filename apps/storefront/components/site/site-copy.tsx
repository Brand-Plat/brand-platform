'use client';

import { createContext, type ReactNode, useContext } from 'react';
import type site from '@/content/site.json';

export type SiteCopy = typeof site;

const SiteCopyContext = createContext<SiteCopy | null>(null);

export function SiteCopyProvider({ copy, children }: { copy: SiteCopy; children: ReactNode }) {
  return <SiteCopyContext.Provider value={copy}>{children}</SiteCopyContext.Provider>;
}

/** The words used all over the shop. Only inside SiteCopyProvider (the root layout). */
export function useSiteCopy(): SiteCopy {
  const copy = useContext(SiteCopyContext);
  if (!copy) throw new Error('useSiteCopy needs SiteCopyProvider (app/layout.tsx).');
  return copy;
}
