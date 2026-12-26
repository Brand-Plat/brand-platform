'use client';

import { type ReactNode, useRef } from 'react';
import CampaignNote from '@/components/checkout/campaign-note';
import CheckoutBar from '@/components/checkout/checkout-bar';
import Totals from '@/components/checkout/totals';
import ArrowRightIcon from '@/components/icons/arrow-right-icon';
import PillText from '@/components/ui/pill-text';
import type { Sums } from '@/lib/client/bag';

/** A checkout step's sums with the way on under them, which phones also keep at the foot of the screen. go: an address, or what pressing it does; null while it can't go on. */
export default function StepAside({
  sums,
  say,
  go,
  children,
}: {
  sums: Sums;
  say: string;
  go: string | (() => void) | null;
  children?: ReactNode;
}) {
  const summary = useRef<HTMLElement>(null);
  const button = (wide: boolean) => {
    const className = `pill pill--key${wide ? ' pill--wide' : ''}`;
    const inside = (
      <>
        <PillText>{say}</PillText>
        <span className="pill__arrow">
          <ArrowRightIcon className="" />
        </span>
      </>
    );
    return typeof go === 'string' ? (
      <a className={className} href={go}>
        {inside}
      </a>
    ) : (
      <button type="button" className={className} data-buy-now="" disabled={!go} onClick={go ?? undefined}>
        {inside}
      </button>
    );
  };
  return (
    <>
      <aside className="summary" aria-label="Your total" ref={summary}>
        <CampaignNote />
        <Totals sums={sums} />
        {button(true)}
        {children}
      </aside>
      <CheckoutBar total={sums.total} until={summary}>
        {button(false)}
      </CheckoutBar>
    </>
  );
}
