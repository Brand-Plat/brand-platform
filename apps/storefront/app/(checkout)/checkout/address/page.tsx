import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import CheckoutFrame from '@/components/checkout/checkout-frame';
import { isSignedIn, signInHref } from '@/lib/auth/session';
import CheckoutAddress from '../_components/checkout-address';

export const metadata: Metadata = { title: { absolute: 'Address' } };

export default async function CheckoutAddressPage() {
  if (!(await isSignedIn())) redirect(signInHref('/checkout/address/'));
  return (
    <CheckoutFrame step={2}>
      <CheckoutAddress />
    </CheckoutFrame>
  );
}
