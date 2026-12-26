'use client';

import { useAction } from '@repo/api-client/react';
import { type FormEvent, useState } from 'react';
import { Icon, IconShape } from '@/components/icons/icon';
import { useSiteCopy } from '@/components/site/site-copy';
import PillText from '@/components/ui/pill-text';
import { loginUrl } from '@/lib/client/login';
import { signedInHere } from '@/lib/client/session';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Signs up for news by email. The choice belongs to the account, so it needs one. */
export default function NewsletterSignup() {
  const text = useSiteCopy().newsletter;
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState<{ text: string; signIn?: boolean } | null>(null);
  const [done, setDone] = useState(false);
  const saveDetails = useAction('updateMe');
  const saveChoice = useAction('setNotificationPreferences');

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email') ?? '').trim();
    const name = String(form.get('name') ?? '').trim();
    if (!EMAIL.test(email)) return setNote({ text: 'Enter an email address like name@example.com.' });
    if (!signedInHere()) return setNote({ text: 'Your choices are kept in your account.', signIn: true });
    setNote(null);
    const saved = await saveDetails.run({ body: { email, ...(name.length > 1 && { name }) } });
    const chosen =
      saved &&
      (await saveChoice.run({ body: { items: [{ channel: 'EMAIL', category: 'MARKETING', enabled: true }] } }));
    if (chosen) setDone(true);
    else setNote({ text: 'We couldn’t save that. Try again.' });
  };

  return (
    <div className="news">
      <div className="news__intro">
        <h2>
          <span>{text.heading[0]}</span> {text.heading[1]}
        </h2>
        <div className="news__about">
          <img src="/app-qr.svg" alt="" width={42} height={42} />
          <p>
            <strong>{text.preferencesTitle}</strong>
            {text.text}
          </p>
        </div>
      </div>
      <form className="news__form" onSubmit={submit} noValidate>
        <h3>{text.preferencesQuestion}</h3>
        <input type="text" name="name" aria-label="Your name" placeholder="Your name" autoComplete="name" />
        <input
          type="email"
          name="email"
          aria-label={text.emailLabel}
          placeholder={text.emailLabel}
          autoComplete="email"
          onChange={() => setNote(null)}
        />
        {/* biome-ignore lint/a11y/useSemanticElements: a fieldset never gets narrower than its content, which a div does. */}
        <div className="news__interests" role="group" aria-label={text.preferencesQuestion}>
          {text.interests.map(({ id, label, value }) => (
            <label key={id}>
              <input type="radio" name="category" value={value} />
              {label}
            </label>
          ))}
        </div>
        <div className="news__options" data-open={open || undefined}>
          <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
            {text.optionsLabel}
            <Icon name="chevronDown" className="" />
          </button>
          <div inert={!open}>
            <div>
              {text.options.map(({ id, label }) => (
                <label key={id}>
                  <input type="checkbox" name="options" value={id} defaultChecked />
                  {label}
                </label>
              ))}
              <a href={text.more.href}>{text.more.label}</a>
            </div>
          </div>
        </div>
        <button type="submit" className="pill" disabled={saveDetails.busy || saveChoice.busy || done}>
          <PillText>{done ? 'Subscribed' : text.submit}</PillText>
          <span className="pill__arrow">
            <svg viewBox="2 2 20 20" className="icon fly" focusable="false" aria-hidden="true">
              <g className="arrow__flight">
                <IconShape name="mail" />
                <IconShape name="mail" className="arrow__next" />
              </g>
            </svg>
          </span>
        </button>
        {note && (
          <p className="news__note" role="alert">
            {note.text}{' '}
            {note.signIn && (
              <button type="button" className="text-link" onClick={() => (window.location.href = loginUrl())}>
                Sign in to finish
              </button>
            )}
          </p>
        )}
        <p className="news__legal">
          {text.legal.before}
          <a href={text.legal.privacy.href}>{text.legal.privacy.label}</a>
          {text.legal.middle}
          <a href={text.legal.unsubscribe.href}>{text.legal.unsubscribe.label}</a>
          {text.legal.after}
        </p>
      </form>
    </div>
  );
}
