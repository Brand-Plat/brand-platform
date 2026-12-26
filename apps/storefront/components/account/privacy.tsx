'use client';

import { useAction } from '@repo/api-client/react';
import { useState } from 'react';
import { showToast } from '@/lib/client/toast';
import { useMine } from '@/lib/hooks/use-mine';
import { longDayOf } from '@/lib/utils/dates';
import Ask from './ask';
import { Go, Trouble } from './pieces';

const TABS = [
  ['EXPORT', 'Request your data'],
  ['DELETION', 'Delete your account'],
] as const;
type Kind = (typeof TABS)[number][0];
const OPEN = ['RECEIVED', 'IN_PROGRESS', 'ON_HOLD', 'VERIFIED'];

/** Request or delete data: one or the other. We answer both by hand, so each shows when it was asked for. */
export default function Privacy() {
  const [tab, setTab] = useState<Kind>('EXPORT');
  const [asking, setAsking] = useState(false);
  const { data, problem, refresh } = useMine('listMyPrivacyRequests');
  const request = useAction('createPrivacyRequest');
  if (!data) return problem ? <Trouble problem={problem} again={refresh} /> : <div className="account__reading" />;
  const asked = data.items.find((r) => r.kind === tab && OPEN.includes(r.status));
  const ask = async (kind: Kind) => {
    if (!(await request.run({ body: { kind } }))) return;
    setAsking(false);
    showToast('We’ve got your request', undefined, true);
  };
  return (
    <>
      <div className="choice" role="tablist" aria-label="Request or delete data">
        {TABS.map(([value, name]) => (
          <label key={value} className="filter-chip" htmlFor={`privacy-${value}`}>
            <input
              type="radio"
              role="tab"
              name="privacy"
              id={`privacy-${value}`}
              value={value}
              checked={tab === value}
              aria-selected={tab === value}
              onChange={() => (setTab(value), request.clear())}
            />
            {name}
          </label>
        ))}
      </div>
      <section className="account-card account-card--text bitten" aria-live="polite">
        {asked ? (
          <>
            <h2>We’re working on it</h2>
            <p role="status">
              You asked on {longDayOf(asked.receivedAt)}.{' '}
              {tab === 'EXPORT'
                ? 'We’ll send you an SMS when your file is ready'
                : 'We’ll send you an SMS when your account is closed'}
              , by {longDayOf(asked.dueAt)} at the latest.
            </p>
          </>
        ) : tab === 'DELETION' ? (
          <>
            <h2>Before you go</h2>
            <p>We can close your account once these are true:</p>
            <ul>
              <li>All payments and refunds are settled.</li>
              <li>Your gift cards are used up.</li>
              <li>All your orders have arrived.</li>
            </ul>
            <p>
              Save any order details you might need first, such as invoices. We have to keep records of what you bought
              for as long as the law asks, and our <a href="/brand-privacy-policy/">Privacy notice</a> says which ones.
            </p>
            <p>
              Need help with something else? Try <a href="/faq/">Help and contact</a> first.
            </p>
            <div className="bite">
              <Go id="delete-data-button" onClick={() => setAsking(true)}>
                Delete account and data
              </Go>
            </div>
          </>
        ) : (
          <>
            <h2>Everything we know, in one file</h2>
            <p>Your data report has your details, addresses, orders, returns, messages and choices.</p>
            <p>It can take up to 30 days to prepare, but it’s usually ready sooner.</p>
            {request.problem && !asking && (
              <p className="is-error" role="alert">
                {request.problem.message}
              </p>
            )}
            <div className="bite">
              <Go id="request-data-button" disabled={request.busy} onClick={() => ask('EXPORT')}>
                Request data file
              </Go>
            </div>
          </>
        )}
      </section>
      {asking && (
        <Ask
          title="Delete your account?"
          say="We’ll close your account and delete your data. Once that’s done it can’t be undone."
          label="Yes, delete it"
          busy={request.busy}
          problem={request.problem?.message}
          onClose={() => setAsking(false)}
          onYes={() => ask('DELETION')}
        />
      )}
    </>
  );
}
