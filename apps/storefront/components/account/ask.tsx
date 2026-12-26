'use client';

import '@/styles/sign-in.css';
import type { FormEvent, ReactNode } from 'react';
import { FieldError } from '@/components/auth/field';
import { Icon } from '@/components/icons/icon';
import TickIcon from '@/components/icons/tick-icon';
import PillText from '@/components/ui/pill-text';
import SiteDialog from '@/components/ui/site-dialog';

type Props = {
  title: string;
  say?: ReactNode;
  label: string;
  busy: boolean;
  problem?: string | undefined;
  onYes: () => void;
  onClose: () => void;
  children?: ReactNode;
};

/** A question in a dialog, with what there is to choose or fill in and the button that does it. Drawn only while it is open. */
export default function Ask({ title, say, label, busy, problem, onYes, onClose, children }: Props) {
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!busy) onYes();
  };
  return (
    <SiteDialog open onClose={onClose} label={title} bodyClass="form-dialog">
      <form className="form-dialog__form" noValidate onSubmit={submit}>
        <h2>{title}</h2>
        {say && <p>{say}</p>}
        {children}
        {problem && <FieldError id="ask">{problem}</FieldError>}
        <div className="form-dialog__ways">
          <button type="submit" className="pill pill--key" disabled={busy}>
            <PillText>{busy ? 'One moment' : label}</PillText>
            <span className="pill__arrow">
              <TickIcon />
            </span>
          </button>
        </div>
      </form>
    </SiteDialog>
  );
}

type Option = { value: string; name: string };

/** A few answers as chips, or many as a menu (list). */
export function Choices({
  name,
  label,
  options,
  value,
  onChange,
  list = false,
}: {
  name: string;
  label: string;
  options: Option[];
  value: string;
  onChange: (value: string) => void;
  list?: boolean;
}) {
  if (list)
    return (
      <div className="auth-field">
        <label htmlFor={`ask-${name}`}>{label}</label>
        <div className="auth-field__box">
          <select id={`ask-${name}`} name={name} value={value} onChange={(e) => onChange(e.target.value)}>
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.name}
              </option>
            ))}
          </select>
          <Icon name="chevronDown" className="" />
        </div>
      </div>
    );
  return (
    <fieldset className="choice">
      <legend>{label}</legend>
      {options.map((o) => (
        <label key={o.value} className="filter-chip">
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={o.value === value}
            onChange={() => onChange(o.value)}
          />
          {o.name}
        </label>
      ))}
    </fieldset>
  );
}
