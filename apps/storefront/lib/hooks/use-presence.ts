'use client';

import { useEffect, useState } from 'react';

/**
 * Keeps something on the page while it leaves. `mounted`: draw it at all.
 * `shown`: its open look; false for the first frame, so it has a closed look
 * to move from, and again for `ms` after `open` turns false.
 */
export function usePresence(open: boolean, ms = 225) {
  const [mounted, setMounted] = useState(false);
  const [shown, setShown] = useState(false);
  if (open && !mounted) setMounted(true);
  useEffect(() => {
    if (!open) {
      setShown(false);
      const gone = window.setTimeout(() => setMounted(false), ms);
      return () => window.clearTimeout(gone);
    }
    const start = window.setTimeout(() => setShown(true), 20);
    return () => window.clearTimeout(start);
  }, [open, ms]);
  return { mounted, shown: shown && open };
}
