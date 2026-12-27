import type { Metadata } from 'next';
import AuthFrame from '@/components/auth/auth-frame';
import { isSignedIn } from '@/lib/auth/session';
import SignInForm from './_components/sign-in-form';

const HOLD_EARLY_SUBMIT = `<script>document.addEventListener("submit",function(e){if(window.signInStarted)return;e.preventDefault();window.signInEarly=e.target},true)</script>`;

export const metadata: Metadata = { title: { absolute: 'Sign in or register - Brand' } };

export default async function SignInPage() {
  return (
    <AuthFrame>
      {/* biome-ignore lint/security/noDangerouslySetInnerHtml: a fixed script of ours, with no value from outside in it. */}
      {/* biome-ignore lint/style/useNamingConvention: React names __html */}
      <div hidden dangerouslySetInnerHTML={{ __html: HOLD_EARLY_SUBMIT }} />
      <SignInForm signedIn={await isSignedIn()} />
    </AuthFrame>
  );
}
