import type { ReactNode } from 'react';
import { isSignedIn } from '@/lib/auth/session';

export default async function SignedIn({ children }: { children: ReactNode }) {
  return (await isSignedIn()) ? children : null;
}
