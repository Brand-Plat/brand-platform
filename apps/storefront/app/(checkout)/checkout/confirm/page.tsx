import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import CheckoutFrame from '@/components/checkout/checkout-frame';
import { isSignedIn, signInHref } from '@/lib/auth/session';
import CheckoutConfirm from '../_components/checkout-confirm';

export const metadata: Metadata = { title: { absolute: 'Confirm' } };

export default async function CheckoutConfirmPage() {
  if (!(await isSignedIn())) redirect(signInHref('/checkout/confirm/'));
  return (
    <CheckoutFrame step={4}>
      <CheckoutConfirm />
    </CheckoutFrame>
  );
}
