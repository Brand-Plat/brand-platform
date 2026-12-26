const FALLBACK = '/myaccount/';

/** The page asked for before signing in, when it is one of the shop's; otherwise the account page. */
export function targetWithin(wanted: string | null, origin: string): string {
  if (!wanted?.startsWith('/')) return FALLBACK;
  try {
    const url = new URL(wanted, origin);
    if (url.origin !== origin || url.pathname.startsWith('//')) return FALLBACK;
    return url.pathname + url.search + url.hash;
  } catch {
    return FALLBACK;
  }
}
