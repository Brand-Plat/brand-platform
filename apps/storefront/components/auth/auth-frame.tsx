import type { ReactNode } from 'react';
import '@/styles/sign-in.css';
import ArrowRightIcon from '@/components/icons/arrow-right-icon';
import LogoNotch from '@/components/layout/logo-notch';
import PillText from '@/components/ui/pill-text';

export default function AuthFrame({ children }: { children: ReactNode }) {
  return (
    <div className="auth">
      <header id="top" tabIndex={-1} className="auth__photo bitten">
        <img src="/images/home/hero-cobalt.jpg" alt="" width={1344} height={756} />
        <LogoNotch titleId="auth-logo-title" />
        <div className="bite bite--left">
          <a className="pill" href="/">
            <PillText>Back to the shop</PillText>
            <span className="pill__arrow">
              <ArrowRightIcon />
            </span>
          </a>
        </div>
      </header>
      <div className="auth__side">
        <main id="main-content" className="auth__form">
          {children}
        </main>
        <footer className="auth__foot">
          <a href="/legal-notice/" data-testid="legal-notice-link" rel="noopener noreferrer" target="_blank">
            Legal notice
          </a>
          <a href="/brand-privacy-policy/" data-testid="privacy-notice-link" rel="noopener noreferrer" target="_blank">
            Privacy notice
          </a>
        </footer>
      </div>
    </div>
  );
}
