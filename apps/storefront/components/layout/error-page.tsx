'use client';

import { type ReactNode, useEffect, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import BrandLogo from '@/components/icons/brand-logo';
import { errorFrame } from '@/components/layout/error-frame';
import GoneOutOfStyle from '@/components/layout/gone-out-of-style';

function digestOf(error: unknown) {
  const digest = (error as { digest?: unknown } | null)?.digest;
  return typeof digest === 'string' ? digest : undefined;
}

function ErrorBody({ error, retry }: { error: unknown; retry: () => void }) {
  const [report, setReport] = useState<'idle' | 'sending' | 'sent'>('idle');
  const send = () => {
    if (report !== 'idle') return;
    setReport('sending');
    fetch('/api/error-report', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ digest: digestOf(error), path: location.pathname }),
    }).then(
      (res) => setReport(res.ok ? 'sent' : 'idle'),
      () => setReport('idle'),
    );
  };
  return (
    <div data-testid="error-page">
      <title>Site can’t be reached right now</title>
      <GoneOutOfStyle
        heading="Site can’t be reached right now"
        text="Try refreshing the page in a minute or two. If it’s still not working, send us an error report and we’ll take a closer look."
        buttons={
          <>
            <button type="button" className="wide-button" onClick={() => retry()} data-testid="error-retry">
              Refresh
            </button>
            <button
              type="button"
              className="wide-button wide-button--outline"
              onClick={send}
              data-testid="error-report"
            >
              Send error report
            </button>
          </>
        }
      />
    </div>
  );
}

/** The error page under a header with only the logo, filling the screen. */
export function BareErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <>
      <header className="error-logo-header" data-testid="error-logo-header">
        <a href="/" aria-label="Back to the shop">
          <BrandLogo titleId="error-page-logo" />
        </a>
      </header>
      <main id="main-content" tabIndex={-1} className="error-fill">
        <ErrorBody error={error} retry={retry} />
      </main>
    </>
  );
}

function shopOf(path: string) {
  if (/^\/men(s)?([-/]|$)/.test(path)) return 'men';
  if (/^\/kids([-/]|$)/.test(path)) return 'kids';
  return 'women';
}

export default function ErrorPage({
  error,
  retry,
  framed = true,
}: {
  error: unknown;
  retry: () => void;
  framed?: boolean;
}) {
  const [frame, setFrame] = useState<ReactNode | null | undefined>(undefined);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    console.error(error);
  }, [error]);
  useEffect(() => {
    if (!framed) return;
    let live = true;
    errorFrame(shopOf(location.pathname)).then(
      (node) => live && setFrame(node),
      () => live && setFrame(null),
    );
    return () => {
      live = false;
    };
  }, [framed]);
  useLayoutEffect(() => {
    if (frame) setSlot(document.getElementById('error-page-slot'));
  }, [frame]);
  if (!framed || frame === null) return <BareErrorPage error={error} retry={retry} />;
  return (
    <>
      {frame}
      {slot && createPortal(<ErrorBody error={error} retry={retry} />, slot)}
    </>
  );
}
