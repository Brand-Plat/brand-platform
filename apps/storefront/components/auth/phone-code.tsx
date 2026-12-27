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
  check?: ((phone: string) => string | null) | undefined;
  onCode: (proof: Proof) => Promise<string | null>;
  children?: ReactNode;
};

const said = (error: unknown) => (isProblem(error) ? error.message : 'Something went wrong. Try again.');

function useCountdown() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (seconds <= 0) return;
    const timer = window.setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [seconds]);
  return [seconds, setSeconds] as const;
}

function useChallenge(purpose: Purpose, onCode: Props['onCode']) {
  const [sent, setSent] = useState<Sent | null>(null);
  const [code, setCode] = useState('');
  const [seconds, setSeconds] = useCountdown();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const send = async (phone: string) => {
    setBusy(true);
    setError(null);
    let isSent = false;
    try {
      const answer = await api('createOtpChallenge', { body: { phone, purpose } });
      setCode('');
      setSent({ ...answer, phone });
      setSeconds(answer.resendAfterSeconds);
      isSent = true;
    } catch (problem) {
      setError(said(problem));
    }
    setBusy(false);
    return isSent;
  };

  const verify = async ({ challengeId, phone }: Sent) => {
    setBusy(true);
    const problem = await onCode({ challengeId, code, phone }).catch(said);
    setBusy(false);
    if (!problem) return true;
    setError(problem);
    setCode('');
    return false;
  };

  const typeCode = (next: string) => {
    setCode(next);
    setError(null);
  };
  const forget = () => {
    setSent(null);
    setError(null);
  };
  return { sent, code, typeCode, seconds, error, setError, busy, send, verify, forget };
}
type Challenge = ReturnType<typeof useChallenge>;

type NumberStepProps = Pick<Props, 'title' | 'say' | 'check' | 'children'> & {
  challenge: Challenge;
  label: string;
  typed: string;
  onType: (typed: string) => void;
};

function NumberStep({ challenge, title, say, label, check, typed, onType, children }: NumberStepProps) {
  const number = useRef<HTMLInputElement>(null);

  const onNumber = (e: FormEvent) => {
    e.preventDefault();
    if (challenge.busy) return;
    const phone = ethiopianNumber(number.current?.value ?? typed);
    const wrong = phone ? check?.(phone) : 'Enter an Ethiopian mobile number, like 0911 234 567';
    if (phone && !wrong) return void challenge.send(phone);
    challenge.setError(wrong ?? null);
    number.current?.focus();
  };

  return (
    <section className="auth-step" data-view="phone">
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
          error={challenge.error}
          data-testid="phone-input"
          onChange={(e) => onType(e.target.value)}
        />
        <GoButton testId="phone-button">{challenge.busy ? 'Sending your code' : 'Send me a code'}</GoButton>
      </form>
      {children}
    </section>
  );
}

function Resend({ seconds, busy, onAgain }: { seconds: number; busy: boolean; onAgain: () => void }) {
  return seconds > 0 ? (
    <>
      No message yet? You can ask for a new code in <span className="auth-code__wait">{seconds}</span> seconds.
    </>
  ) : (
    <>
      No message yet?{' '}
      <button type="button" className="auth-link" disabled={busy} onClick={onAgain}>
        Send a new code
      </button>
    </>
  );
}

function CodeStep({ challenge, sent }: { challenge: Challenge; sent: Sent }) {
  const { code, busy } = challenge;
  const boxes = useRef<HTMLInputElement>(null);

  useEffect(() => boxes.current?.focus(), []);
  const sendAgain = async () => {
    if (await challenge.send(sent.phone)) boxes.current?.focus();
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (code.length < CODE_LENGTH) {
      challenge.setError('Enter all six digits');
      boxes.current?.focus();
      return;
    }
    if (!(await challenge.verify(sent))) boxes.current?.focus();
  };

  const demoCode = codeToShow(sent);
  return (
    <section className="auth-step" data-view="code">
      <h1 className="display" data-testid="otp-page-header">
        Check your messages
      </h1>
      <p className="auth-step__say">
        We’ve sent a six-digit code to <b>{spacedNumber(sent.phone)}</b>
      </p>
      <form className="auth-step__form" noValidate onSubmit={onSubmit}>
        <CodeField ref={boxes} id="passcode" code={code} error={challenge.error} onChange={challenge.typeCode} />
        {demoCode && (
          <p className="auth-demo" data-demo-code={demoCode}>
            Demo shop, so no SMS is sent. Your code is <b>{demoCode}</b>
          </p>
        )}
        <GoButton testId="otp-form-submit-button">{busy ? 'Checking' : 'Continue'}</GoButton>
      </form>
      <p className="auth-small">
        <Resend seconds={challenge.seconds} busy={busy} onAgain={sendAgain} />
      </p>
      <p className="auth-small">
        Wrong number?{' '}
        <button type="button" className="auth-link" onClick={challenge.forget}>
          Change it
        </button>
      </p>
    </section>
  );
}

export default function PhoneCode({ purpose, title, say, label = 'Mobile number', check, onCode, children }: Props) {
  const [typed, setTyped] = useState('');
  const challenge = useChallenge(purpose, onCode);

  if (challenge.sent) return <CodeStep challenge={challenge} sent={challenge.sent} />;
  return (
    <NumberStep
      challenge={challenge}
      title={title}
      say={say}
      label={label}
      check={check}
      typed={typed}
      onType={(next) => {
        setTyped(next);
        challenge.setError(null);
      }}
    >
      {children}
    </NumberStep>
  );
}
