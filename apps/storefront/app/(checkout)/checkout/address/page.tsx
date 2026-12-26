import type { Metadata } from 'next';
import CheckoutFrame from '@/components/checkout/checkout-frame';
import { requireSignIn } from '@/lib/auth/session';
import { CHECKOUT } from '@/lib/utils/paths';
import CheckoutAddress from '../_components/checkout-address';

export const metadata: Metadata = { title: { absolute: 'Address' } };

export default async function CheckoutAddressPage() {
  await requireSignIn(CHECKOUT.address);
  return (
    <CheckoutFrame step={2}>
      <CheckoutAddress />
    </CheckoutFrame>
  );
}
