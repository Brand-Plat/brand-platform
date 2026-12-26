import type { Metadata } from 'next';
import CheckoutFrame from '@/components/checkout/checkout-frame';
import { requireSignIn } from '@/lib/auth/session';
import { CHECKOUT } from '@/lib/utils/paths';
import CheckoutConfirm from '../_components/checkout-confirm';

export const metadata: Metadata = { title: { absolute: 'Confirm' } };

export default async function CheckoutConfirmPage() {
  await requireSignIn(CHECKOUT.confirm);
  return (
    <CheckoutFrame step={4}>
      <CheckoutConfirm />
    </CheckoutFrame>
  );
}
