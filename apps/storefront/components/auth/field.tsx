import '@/styles/sign-in.css';
import type { InputHTMLAttributes, ReactNode, Ref } from 'react';
import InfoIcon from '@/components/icons/info-icon';

type Props = InputHTMLAttributes<HTMLInputElement> & {
  id: string;
  label: string;
  error?: string | null | undefined;
  hint?: ReactNode;
  before?: string;
  ref?: Ref<HTMLInputElement>;
  children?: ReactNode;
};

/** What is wrong with a field, said under it. */
export function FieldError({ id, children }: { id: string; children: string }) {
  return (
    <p className="auth-field__error" id={`${id}-error`} role="alert">
      <InfoIcon className="" />
      {children}
    </p>
  );
}

/** A labelled outline to type in. before: words that always start it ("+251"); children: a word at its end ("Edit"). */
export default function Field({ id, label, error, hint, before, children, ...input }: Props) {
  const described = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className="auth-field">
      <label htmlFor={id}>{label}</label>
      <div className="auth-field__box">
        {before && <span className="auth-field__before">{before}</span>}
        <input id={id} aria-invalid={error ? true : undefined} aria-describedby={described} {...input} />
        {children}
      </div>
      {error ? (
        <FieldError id={id}>{error}</FieldError>
      ) : (
        hint && (
          <p className="auth-field__hint" id={`${id}-hint`}>
            {hint}
          </p>
        )
      )}
    </div>
  );
}
