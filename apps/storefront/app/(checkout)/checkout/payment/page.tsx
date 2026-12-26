import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import CheckoutFrame from '@/components/checkout/checkout-frame';
import { isSignedIn, signInHref } from '@/lib/auth/session';
import CheckoutPayment from '../_components/checkout-payment';

export const metadata: Metadata = { title: { absolute: 'Payment' } };

export default async function CheckoutPaymentPage() {
  if (!(await isSignedIn())) redirect(signInHref('/checkout/payment/'));
  return (
    <CheckoutFrame step={3}>
      <CheckoutPayment />
    </CheckoutFrame>
  );
}
