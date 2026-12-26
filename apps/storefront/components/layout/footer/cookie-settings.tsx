'use client';

import { openCookiePreferences } from '@/lib/client/consent';

/** Opens the cookie preferences again (components/site/cookie-banner.tsx). */
export default function CookieSettings({ children }: { children: string }) {
  return (
    <button type="button" aria-haspopup="dialog" onClick={openCookiePreferences}>
      {children}
    </button>
  );
}
