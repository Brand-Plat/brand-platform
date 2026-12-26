'use client';

import { useSearchParams } from 'next/navigation';
import { Icon } from '@/components/icons/icon';
import { CHECKOUT, doneHref } from '@/lib/utils/paths';

const STEPS = [
  { name: 'Sign in', path: '/login' },
  { name: 'Address', path: CHECKOUT.address },
  { name: 'Payment', path: CHECKOUT.payment },
  { name: 'Confirm', path: CHECKOUT.confirm },
  { name: 'Done!', path: CHECKOUT.done },
];

/**
 * The checkout's steps, each one a way back to it. step: the one the visitor
 * is on, from 1. Once an order is placed all are done, and they lead to that
 * order's own details (?order=<number>).
 */
export default function CheckoutSteps({ step }: { step: number }) {
  const order = useSearchParams().get('order');
  const query = order ? `?order=${encodeURIComponent(order)}` : '';
  const after = order ? doneHref(order) : CHECKOUT.confirm;
  return (
    <nav className="steps" aria-label="Checkout steps" id="checkout-stepper">
      <ol>
        {STEPS.map(({ name, path }, i) => {
          const done = i + 1 < step || !!order;
          const inside = (
            <>
              <span className="steps__mark">{done ? <Icon name="tick" className="" /> : i + 1}</span>
              {name}
            </>
          );
          const open = i + 1 < STEPS.length || !!order;
          return (
            <li key={name} className={done ? 'is-done' : undefined} aria-current={i + 1 === step ? 'step' : undefined}>
              {open ? (
                <a href={i === 0 ? `${path}?target=${encodeURIComponent(after)}` : path + query}>{inside}</a>
              ) : (
                <span>{inside}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
