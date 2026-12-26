import type { Metadata } from 'next';
import CheckoutFrame from '@/components/checkout/checkout-frame';
import { requireSignIn } from '@/lib/auth/session';
import CheckoutDone from '../_components/checkout-done';

export const metadata: Metadata = { title: { absolute: 'Done!' } };

export default async function CheckoutDonePage() {
  await requireSignIn('/myaccount/orders/');
  return (
    <CheckoutFrame step={5}>
      <CheckoutDone />
    </CheckoutFrame>
  );
}
