import type { ReactNode } from 'react';
import '@/styles/account.css';
import AccountNav from './account-nav';

export default function AccountFrame({
  path,
  title,
  line,
  action,
  children,
}: {
  path: string;
  title?: string;
  line?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="account">
      <AccountNav path={path} />
      <main id="main-content" tabIndex={-1} className="account__page">
        {title && (
          <header className="account__head">
            <div>
              <h1 className="page-hero__title">{title}</h1>
              {line && <p>{line}</p>}
            </div>
            {action}
          </header>
        )}
        {children}
      </main>
    </div>
  );
}
