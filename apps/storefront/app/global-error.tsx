'use client';

import '@/styles/tokens.css';
import '@/styles/base.css';
import '@/styles/design-system.css';
import '@/styles/pieces.css';
import '@/styles/hero.css';
import { useEffect } from 'react';
import { BareErrorPage } from '@/components/layout/error-page';

/**
 * When the root layout itself fails, or a page outside every route group. It
 * stands in for the root layout, so it brings its own <html>, <body> and
 * stylesheets, and shows the error page under a header with only the logo.
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <html lang="en-GB">
      <body>
        <BareErrorPage error={error} retry={retry} />
      </body>
    </html>
  );
}
