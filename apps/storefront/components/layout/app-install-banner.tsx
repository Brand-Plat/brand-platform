'use client';

import { useState } from 'react';
import CloseIcon from '@/components/icons/close-icon';
import { useSiteCopy } from '@/components/site/site-copy';
import { secure } from '@/lib/client/session';

const COOKIE = 'app-banner-closed';
const DAYS = 21;

/** Phones only, above the header: the way to our app. Closing it hides it for 21 days (a cookie, which the server reads too). */
export default function AppInstallBanner() {
  const text = useSiteCopy().appBanner;
  const [closed, setClosed] = useState(false);
  if (closed) return null;
  const close = () => {
    document.cookie = `${COOKIE}=true; max-age=${DAYS * 24 * 60 * 60}; path=/; samesite=lax${secure()}`;
    setClosed(true);
  };
  return (
    <div className="app-banner" data-app-install-banner="">
      <button type="button" aria-label={text.close} onClick={close}>
        <CloseIcon />
      </button>
      <p>
        <strong>{text.name}</strong>
        <span>{text.line}</span>
      </p>
      <a href={text.href}>{text.cta}</a>
    </div>
  );
}
