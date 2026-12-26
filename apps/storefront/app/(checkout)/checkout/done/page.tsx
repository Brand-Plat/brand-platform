import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import CheckoutFrame from '@/components/checkout/checkout-frame';
import { isSignedIn, signInHref } from '@/lib/auth/session';
import CheckoutDone from '../_components/checkout-done';

export const metadata: Metadata = { title: { absolute: 'Done!' } };

export default async function CheckoutDonePage() {
  if (!(await isSignedIn())) redirect(signInHref('/myaccount/orders/'));
  return (
    <CheckoutFrame step={5}>
      <CheckoutDone />
    </CheckoutFrame>
  );
}
