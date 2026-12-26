import type { Metadata } from 'next';
import CheckoutFrame from '@/components/checkout/checkout-frame';
import { requireSignIn } from '@/lib/auth/session';
import { CHECKOUT } from '@/lib/utils/paths';
import CheckoutPayment from '../_components/checkout-payment';

export const metadata: Metadata = { title: { absolute: 'Payment' } };

export default async function CheckoutPaymentPage() {
  await requireSignIn(CHECKOUT.payment);
  return (
    <CheckoutFrame step={3}>
      <CheckoutPayment />
    </CheckoutFrame>
  );
}
