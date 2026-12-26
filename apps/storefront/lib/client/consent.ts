const COOKIE_CHOICES = ['analytics', 'maps'] as const;
export type Cookies = Record<(typeof COOKIE_CHOICES)[number], boolean>;

const KEY = 'cookie-choices';
const OPEN_PREFERENCES = 'consent:open-preferences';
const CHANGED = 'consent:changed';

/** The answer given; null until there is one. */
export function cookieChoices(): Cookies | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Cookies> | null;
    return saved && { analytics: saved.analytics === true, maps: saved.maps === true };
  } catch {
    return null;
  }
}

export function saveCookieChoices(choices: Cookies) {
  try {
    localStorage.setItem(KEY, JSON.stringify(choices));
  } catch {}
  window.dispatchEvent(new Event(CHANGED));
}

export const openCookiePreferences = () => window.dispatchEvent(new Event(OPEN_PREFERENCES));

export function onOpenCookiePreferences(listener: () => void) {
  window.addEventListener(OPEN_PREFERENCES, listener);
  return () => window.removeEventListener(OPEN_PREFERENCES, listener);
}
