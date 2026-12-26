import { redirect } from 'next/navigation';
import { CHECKOUT } from '@/lib/utils/paths';

export default function CheckoutPage() {
  redirect(CHECKOUT.confirm);
}
