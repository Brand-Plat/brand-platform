'use client';

import { type ReactNode, type RefObject, useEffect, useState } from 'react';

/**
 * Phones: the total and the way on, held at the bottom of the screen until the
 * order summary itself (until) comes into view.
 */
export default function CheckoutBar({
  total,
  until,
  children,
}: {
  total: string;
  until: RefObject<HTMLElement | null>;
  children: ReactNode;
}) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = until.current;
    if (!el) return;
    const see = new IntersectionObserver(([e]) => setShown(!e!.isIntersecting && e!.boundingClientRect.top > 0));
    see.observe(el);
    return () => see.disconnect();
  }, [until]);
  return (
    <div className={`checkout-bar${shown ? ' is-shown' : ''}`} inert={!shown}>
      <p>
        <small>Total</small>
        <strong>{total}</strong>
      </p>
      {children}
    </div>
  );
}
