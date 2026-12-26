import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import CheckoutFrame from '@/components/checkout/checkout-frame';
import { requireSignIn } from '@/lib/auth/session';
import { demoShop } from '@/lib/utils/demo-shop';
import CheckoutPay from '../../_components/checkout-pay';

export const metadata: Metadata = { title: { absolute: 'Pay with your wallet' } };

export default async function CheckoutPayPage({ params }: { params: Promise<{ intentId: string }> }) {
  if (!demoShop()) notFound();
  const { intentId } = await params;
  await requireSignIn(`/checkout/pay/${intentId}`);
  return (
    <CheckoutFrame step={4}>
      <CheckoutPay intentId={intentId} />
    </CheckoutFrame>
  );
}
