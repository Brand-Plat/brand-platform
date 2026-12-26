import { api, isProblem } from '@repo/api-client';
import { showToast } from '@/lib/client/toast';
import { targetWithin } from '@/lib/utils/target';

const COOKIE = 'signed-in';
const MONTH = 60 * 60 * 24 * 30;
const SIGN_OUT_MS = 10_000;

/** The end of a cookie the page sets: on https, for https only (docs/security/SECURITY_TESTING.md section 5). */
export const secure = () => (location.protocol === 'https:' ? '; secure' : '');

export const signedInHere = () => document.cookie.split('; ').includes(`${COOKIE}=1`);

export function markSignedIn(on: boolean) {
  document.cookie = `${COOKIE}=${on ? 1 : ''}; path=/; max-age=${on ? MONTH : 0}; samesite=lax${secure()}`;
}

/** Ends the session on the server. False when it may still be open: then nothing here says otherwise. */
export async function endSession(): Promise<boolean> {
  try {
    await api('revokeCurrentSession', {}, { signal: AbortSignal.timeout(SIGN_OUT_MS) });
  } catch (error) {
    if (!isProblem(error) || error.status !== 401) return false;
  }
  markSignedIn(false);
  return true;
}

/** Ends the session and goes to the shop's home, or says that it could not. */
export async function signOut() {
  if (await endSession()) window.location.href = '/';
  else showToast('You’re still signed in. Check your connection and try again.');
}

/** The page asked for before signing in, when it is one of ours. */
export function targetHere() {
  const wanted = new URLSearchParams(window.location.search).get('target');
  return targetWithin(wanted, window.location.origin);
}
