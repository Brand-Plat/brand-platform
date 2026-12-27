'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import CloseIcon from '@/components/icons/close-icon';
import { type Cookies, cookieChoices, onOpenCookiePreferences, saveCookieChoices } from '@/lib/client/consent';

const KINDS: { key: keyof Cookies | 'essential'; name: string; text: string }[] = [
  {
    key: 'essential',
    name: 'Essential',
    text: 'Keep you signed in, keep your bag and protect your account. The shop doesn’t work without them.',
  },
  {
    key: 'analytics',
    name: 'Analytics',
    text: 'Show us, without your name, what works in the shop and what doesn’t. This is our own system: nothing goes to advertising companies.',
  },
  { key: 'maps', name: 'Maps', text: 'Load the map at checkout, so you can pin the place we deliver to.' },
];
const NONE: Cookies = { analytics: false, maps: false };
const ALL: Cookies = { analytics: true, maps: true };

export default function CookieBanner() {
  const [asking, setAsking] = useState(false);
  const [choices, setChoices] = useState(NONE);
  const preferences = useRef<HTMLDialogElement>(null);

  const openPreferences = useCallback(() => {
    setChoices(cookieChoices() ?? NONE);
    preferences.current?.showModal();
  }, []);
  useEffect(() => {
    setAsking(cookieChoices() === null);
    return onOpenCookiePreferences(openPreferences);
  }, [openPreferences]);

  const answer = (next: Cookies) => {
    saveCookieChoices(next);
    setAsking(false);
    preferences.current?.close();
  };

  return (
    <>
      {asking && (
        <section className="cookie-bar" role="dialog" aria-labelledby="cookie-title">
          <h2 id="cookie-title">We’ll tailor your experience</h2>
          <p>
            We use cookies to keep the shop working and safe. If you allow it, we also use them to see what works in the
            shop and to show a map at checkout. We never share them with advertising companies, and you can change your
            mind at any time. Read more in our <a href="/brand-privacy-policy/">privacy notice</a>.
          </p>
          <div className="cookie-buttons">
            <button type="button" onClick={() => answer(NONE)}>
              Only essential
            </button>
            <button type="button" onClick={openPreferences}>
              Set preferences
            </button>
            <button type="button" className="is-key" onClick={() => answer(ALL)}>
              Accept all
            </button>
          </div>
        </section>
      )}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: the click is on the dimmed page around it; Escape closes a modal dialog by itself and the Close button does the same. */}
      <dialog
        ref={preferences}
        className="cookie-window"
        aria-labelledby="cookie-window-title"
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      >
        <div>
          <header>
            <h2 id="cookie-window-title">Preferences</h2>
            <button type="button" aria-label="Close" onClick={() => preferences.current?.close()}>
              <CloseIcon />
            </button>
          </header>
          <p>Choose which cookies we may use.</p>
          <ul role="list">
            {KINDS.map(({ key, name, text }) => (
              <li key={key}>
                <label htmlFor={`cookies-${key}`}>{name}</label>
                <p id={`cookies-${key}-text`}>{text}</p>
                <input
                  id={`cookies-${key}`}
                  type="checkbox"
                  // biome-ignore lint/a11y/useAriaPropsForRole: the checkbox itself says whether it is on; ARIA in HTML allows no aria-checked on it.
                  role="switch"
                  aria-describedby={`cookies-${key}-text`}
                  disabled={key === 'essential'}
                  checked={key === 'essential' || choices[key]}
                  onChange={(e) => setChoices({ ...choices, [key]: e.target.checked })}
                />
              </li>
            ))}
          </ul>
          <div className="cookie-buttons">
            <button type="button" onClick={() => answer(choices)}>
              Save settings
            </button>
            <button type="button" className="is-key" onClick={() => answer(ALL)}>
              Accept all
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
