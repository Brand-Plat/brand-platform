import type { Metadata } from 'next';
import AuthFrame from '@/components/auth/auth-frame';
import SignOutButton from './_components/sign-out-button';

export const metadata: Metadata = { title: { absolute: 'Sign out - Brand' } };

/** Asks first: opening an address must not sign anyone out (TM-011, docs/security/THREAT_MODEL.md). */
export default function SignOutPage() {
  return (
    <AuthFrame>
      <section className="auth-step">
        <h1 className="display">Sign out?</h1>
        <p className="auth-step__say">You can sign in again at any time with your phone number.</p>
        <SignOutButton />
      </section>
    </AuthFrame>
  );
}
