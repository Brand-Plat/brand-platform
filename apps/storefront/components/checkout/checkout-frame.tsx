import type { ReactNode } from 'react';
import CheckoutSteps from '@/components/checkout/checkout-steps';
import { Icon } from '@/components/icons/icon';
import CookieSettings from '@/components/layout/footer/cookie-settings';
import LogoNotch from '@/components/layout/logo-notch';
import { POLICY } from '@/lib/utils/paths';

const LINKS = [
  { text: 'Need help?', href: '/faq/' },
  { text: 'Privacy notice', href: POLICY.privacy },
  { text: 'Terms & Conditions', href: POLICY.terms },
  { text: 'Legal notice', href: '/legal-notice/' },
];

/** step: the one the visitor is on, from 1. */
export default function CheckoutFrame({ step, children }: { step: number; children: ReactNode }) {
  return (
    <div className="checkout" data-testid="checkout-page">
      <div id="top" tabIndex={-1} />
      <header className="checkout-top">
        <div className="checkout-top__bar">
          <a className="checkout-top__back" href="/">
            <Icon name="arrowLeft" />
            <span>Back to the shop</span>
          </a>
          <LogoNotch titleId="checkout-logo-title" />
          <span className="checkout-top__secure">Secure payment</span>
        </div>
      </header>
      <CheckoutSteps step={step} />
      <main id="main-content">{children}</main>
      <footer className="checkout-foot">
        <ul>
          {LINKS.map((l) => (
            <li key={l.text}>
              <a href={l.href} target="_blank" rel="noopener noreferrer">
                {l.text}
              </a>
            </li>
          ))}
          <li>
            <CookieSettings>Cookie settings</CookieSettings>
          </li>
        </ul>
      </footer>
    </div>
  );
}
