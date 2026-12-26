'use client';

import { type ReactNode, useRef } from 'react';

/** Lets keyboard users jump past a long row, from either side of it. Each button shows only while it has focus (.skip-over, pieces.css). */
export default function SkipOver({ label, children }: { label: string; children: ReactNode }) {
  const before = useRef<HTMLButtonElement>(null);
  const after = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={before} type="button" className="skip-over" onClick={() => after.current?.focus()}>
        Skip forwards over {label}
      </button>
      {children}
      <button ref={after} type="button" className="skip-over" onClick={() => before.current?.focus()}>
        Skip backwards over {label}
      </button>
    </>
  );
}
