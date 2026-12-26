'use client';

import { Go } from '@/components/account/pieces';
import { loginUrl } from '@/lib/client/login';

/** Help's Sign in: comes back to the page it was on. */
export default function SignInPill() {
  return (
    <Go className="pill--key" aria-label="Sign in" onClick={() => (window.location.href = loginUrl())}>
      Sign in
    </Go>
  );
}
