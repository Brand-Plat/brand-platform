import { redirect } from 'next/navigation';
import AccountPage from '@/components/account/account-page';
import { isSignedIn, signInHref } from '@/lib/auth/session';
import { lastShop } from '@/lib/data/last-shop';

export default async function MyAccount() {
  if (!(await isSignedIn())) redirect(signInHref('/myaccount/'));
  return <AccountPage shop={await lastShop()} />;
}
