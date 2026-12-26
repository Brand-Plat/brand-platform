import Footer from '@/components/layout/footer/footer';
import Header from '@/components/layout/header/header';
import ShopShell from '@/components/layout/shop-shell';
import { firstNameOf, getCustomer } from '@/lib/auth/session';
import type { Shop } from '@/lib/utils/shop';
import { Overview } from './pages';

export default async function AccountPage({ shop }: { shop: Shop }) {
  return (
    <ShopShell header={<Header shop={shop} />} footer={<Footer />} appBanner>
      <Overview name={firstNameOf(await getCustomer())} />
    </ShopShell>
  );
}
