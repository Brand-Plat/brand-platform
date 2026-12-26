import AccountPage from '@/components/account/account-page';
import { requireSignIn } from '@/lib/auth/session';
import { lastShop } from '@/lib/data/last-shop';

export default async function MyAccount() {
  await requireSignIn('/myaccount/');
  return <AccountPage shop={await lastShop()} />;
}
