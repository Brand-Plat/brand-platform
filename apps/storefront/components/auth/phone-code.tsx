'use client';

import '@/styles/sign-in.css';
import { type Answer, api, type Body, isProblem } from '@repo/api-client';
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import CodeField, { CODE_LENGTH } from '@/components/auth/code-field';
import Field from '@/components/auth/field';
import GoButton from '@/components/auth/go-button';
import { codeToShow } from '@/lib/utils/demo-shop';
import { ethiopianNumber, spacedNumber } from '@/lib/utils/phone';

type Purpose = Body<'createOtpChallenge'>['purpose'];
type Sent = Answer<'createOtpChallenge'> & { phone: string };
export type Proof = { challengeId: string; code: string; phone: string };

type Props = {
  purpose: Purpose;
  title: string;
  say?: ReactNode;
  label?: string;
  check?: (phone: string) => string | null;
  onCode: (proof: Proof) => Promise<string | null>;
  children?: ReactNode;
};

const said = (error: unknown) => (isProblem(error) ? error.message : 'Something went wrong. Try again.');

export default function PhoneCode({ purpose, title, say, label = 'Mobile number', check, onCode, children }: Props) {
  const [typed, setTyped] = useState('');
  const [sent, setSent] = useState<Sent | null>(null);
  const [code, setCode] = useState('');
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const number = useRef<HTMLInputElement>(null);
  const boxes = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (seconds <= 0) return;
    const timer = window.setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [seconds]);
  useEffect(() => {
    if (sent) boxes.current?.focus();
  }, [sent]);

  const send = async (phone: string) => {
    setBusy(true);
    setError(null);
    try {
      const answer = await api('createOtpChallenge', { body: { phone, purpose } });
      setCode('');
      setSent({ ...answer, phone });
      setSeconds(answer.resendAfterSeconds);
    } catch (problem) {
      setError(said(problem));
    }
    setBusy(false);
  };

  const onNumber = (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const phone = ethiopianNumber(number.current?.value ?? typed);
    const wrong = phone ? check?.(phone) : 'Enter an Ethiopian mobile number, like 0911 234 567';
    if (phone && !wrong) return void send(phone);
    setError(wrong ?? null);
    number.current?.focus();
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || !sent) return;
    if (code.length < CODE_LENGTH) {
      setError('Enter all six digits');
      boxes.current?.focus();
      return;
    }
    setBusy(true);
    const problem = await onCode({ challengeId: sent.challengeId, code, phone: sent.phone });
    setBusy(false);
    if (!problem) return;
    setError(problem);
    setCode('');
    boxes.current?.focus();
  };

  if (!sent)
    return (
      <section className="auth-step" key="phone" data-view="phone">
        <h1 className="display">{title}</h1>
        {say && <p className="auth-step__say">{say}</p>}
        <form className="auth-step__form" noValidate method="POST" onSubmit={onNumber}>
          <Field
            ref={number}
            id="phone"
            name="phone"
            label={label}
            before="+251"
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            enterKeyHint="go"
            placeholder="911 234 567"
            defaultValue={typed}
            error={error}
            data-testid="phone-input"
            onChange={(e) => {
              setTyped(e.target.value);
              setError(null);
            }}
          />
          <GoButton testId="phone-button">{busy ? 'Sending your code' : 'Send me a code'}</GoButton>
        </form>
        {children}
      </section>
    );

  const demoCode = codeToShow(sent);
  return (
    <section className="auth-step" key="code" data-view="code">
      <h1 className="display" data-testid="otp-page-header">
        Check your messages
      </h1>
      <p className="auth-step__say">
        We’ve sent a six-digit code to <b>{spacedNumber(sent.phone)}</b>
      </p>
      <form className="auth-step__form" noValidate onSubmit={onSubmit}>
        <CodeField
          ref={boxes}
          id="passcode"
          code={code}
          error={error}
          onChange={(next) => {
            setCode(next);
            setError(null);
          }}
        />
        {demoCode && (
          <p className="auth-demo" data-demo-code={demoCode}>
            Demo shop, so no SMS is sent. Your code is <b>{demoCode}</b>
          </p>
        )}
        <GoButton testId="otp-form-submit-button">{busy ? 'Checking' : 'Continue'}</GoButton>
      </form>
      <p className="auth-small">
        {seconds > 0 ? (
          <>
            No message yet? You can ask for a new code in <span className="auth-code__wait">{seconds}</span> seconds.
          </>
        ) : (
          <>
            No message yet?{' '}
            <button type="button" className="auth-link" disabled={busy} onClick={() => send(sent.phone)}>
              Send a new code
            </button>
          </>
        )}
      </p>
      <p className="auth-small">
        Wrong number?{' '}
        <button
          type="button"
          className="auth-link"
          onClick={() => {
            setSent(null);
            setError(null);
          }}
        >
          Change it
        </button>
      </p>
    </section>
  );
}
