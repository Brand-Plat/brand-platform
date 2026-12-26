'use client';

import { api, isProblem } from '@repo/api-client';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import Field from '@/components/auth/field';
import GoButton from '@/components/auth/go-button';
import PhoneCode, { type Proof } from '@/components/auth/phone-code';
import { markSignedIn, targetHere } from '@/lib/client/session';

type EarlySubmit = { signInStarted?: boolean; signInEarly?: HTMLFormElement | undefined };

export default function SignInForm({ signedIn }: { signedIn: boolean }) {
  const [isNew, setIsNew] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const name = useRef<HTMLInputElement>(null);

  useEffect(() => markSignedIn(signedIn), [signedIn]);

  useEffect(() => {
    const early = window as Window & EarlySubmit;
    early.signInStarted = true;
    if (early.signInEarly?.isConnected) early.signInEarly.requestSubmit();
    early.signInEarly = undefined;
  }, []);

  useEffect(() => {
    if (isNew) name.current?.focus();
  }, [isNew]);

  const signIn = async ({ challengeId, code }: Proof) => {
    try {
      const { isNewCustomer } = await api('createSession', {
        body: { challengeId, code, device: { platform: 'web' } },
      });
      markSignedIn(true);
      if (isNewCustomer) setIsNew(true);
      else window.location.href = targetHere();
      return null;
    } catch (problem) {
      return isProblem(problem) ? problem.message : 'Something went wrong. Try again.';
    }
  };

  const onName = async (e: FormEvent) => {
    e.preventDefault();
    const value = name.current?.value.trim() ?? '';
    if (value.length < 2) return setError('Enter your name');
    try {
      await api('updateMe', { body: { name: value } });
      window.location.href = targetHere();
    } catch (problem) {
      setError(isProblem(problem) ? problem.message : 'Something went wrong. Try again.');
    }
  };

  if (isNew)
    return (
      <section className="auth-step" key="name" data-view="name">
        <h1 className="display">Nice to meet you</h1>
        <p className="auth-step__say">What should we call you? It also goes on your parcels.</p>
        <form className="auth-step__form" noValidate onSubmit={onName}>
          <Field
            ref={name}
            id="name"
            name="name"
            label="Full name"
            autoComplete="name"
            enterKeyHint="go"
            maxLength={80}
            error={error}
            data-testid="name-input"
            onChange={() => setError(null)}
          />
          <GoButton testId="name-button">Continue</GoButton>
        </form>
      </section>
    );

  return (
    <PhoneCode
      purpose="LOGIN"
      title="Sign in or register"
      say="We’ll text you a code. No password to remember."
      onCode={signIn}
    >
      <p className="auth-small">
        When you create an account, you agree to our{' '}
        <a href="/brand-terms/" target="_blank" rel="noopener noreferrer">
          Terms of use
        </a>
        . Learn how we handle your data in our{' '}
        <a href="/brand-privacy-policy/" target="_blank" rel="noopener noreferrer">
          Privacy notice
        </a>
        .
      </p>
    </PhoneCode>
  );
}
