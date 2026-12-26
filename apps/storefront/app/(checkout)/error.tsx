'use client';

import ErrorPage from '@/components/layout/error-page';

export default function PageError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorPage error={error} retry={retry} framed={false} />;
}
