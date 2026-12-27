'use client';

import type { Ref } from 'react';
import { FieldError } from '@/components/auth/field';
import { upTo } from '@/lib/utils/keyed';

export const CODE_LENGTH = 6;
const digitsOf = (typed: string) => typed.replace(/\D/g, '').slice(0, CODE_LENGTH);

/** Six boxes drawn under one clear input, so typing, pasting and the phone's own code suggestion all work. */
export default function CodeField({
  id,
  code,
  error,
  onChange,
  ref,
}: {
  id: string;
  code: string;
  error: string | null;
  onChange: (code: string) => void;
  ref?: Ref<HTMLInputElement>;
}) {
  return (
    <div className="auth-field">
      <label htmlFor={id}>Enter your code</label>
      <div className="auth-code" data-testid="otp-form-wrapper" data-error={error ? true : undefined}>
        <input
          ref={ref}
          id={id}
          name="passcode"
          type="text"
          maxLength={CODE_LENGTH}
          inputMode="numeric"
          autoComplete="one-time-code"
          enterKeyHint="go"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          data-testid="otp-form-input"
          value={code}
          onChange={(e) => onChange(digitsOf(e.target.value))}
        />
        {upTo(CODE_LENGTH).map((place) => (
          <span
            key={place}
            className="auth-code__box"
            aria-hidden="true"
            data-next={place === Math.min(code.length, CODE_LENGTH - 1) || undefined}
          >
            {code[place] ?? ''}
          </span>
        ))}
      </div>
      {error && <FieldError id={id}>{error}</FieldError>}
    </div>
  );
}
