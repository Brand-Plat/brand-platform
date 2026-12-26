'use client';

import { signOut } from '@/lib/client/session';

export default function SignOutButton() {
  return (
    <button type="button" className="wide-button" onClick={() => void signOut()}>
      Sign out
    </button>
  );
}
