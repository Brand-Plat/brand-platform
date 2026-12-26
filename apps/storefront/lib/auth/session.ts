import 'server-only';

import type { Answer } from '@repo/api-client';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { apiAsVisitor } from '@/lib/auth/api';

const SESSION_COOKIE = 'customer_session';

export type Customer = Answer<'getMe'>;

/** Who is signed in, asked once per page; null when nobody is, or the API can't say. */
export const getCustomer = cache(async (): Promise<Customer | null> => {
  if (!(await cookies()).has(SESSION_COOKIE)) return null;
  try {
    return await apiAsVisitor('getMe');
  } catch {
    return null;
  }
});

export const isSignedIn = async () => (await getCustomer()) !== null;

/** The name to greet somebody by; empty until they have told us one. */
export const firstNameOf = (customer: Customer | null) => customer?.name?.trim().split(/\s+/)[0] ?? '';

/** The sign-in page, coming back to `target` afterwards. */
export const signInHref = (target: string) => `/login?target=${encodeURIComponent(target)}`;

/** Sends a visitor who is not signed in to the sign-in page, which comes back to `target`. */
export async function requireSignIn(target: string) {
  if (!(await isSignedIn())) redirect(signInHref(target));
}

/** Where "Your account" goes: the account, or first the sign-in page. */
export const accountHref = (signedIn: boolean) => (signedIn ? '/myaccount' : signInHref('/myaccount/'));
