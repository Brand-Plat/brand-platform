import type { Metadata } from 'next';
import Footer from '@/components/layout/footer/footer';
import Header from '@/components/layout/header/header';
import PageUnavailable from '@/components/layout/page-unavailable';
import ShopShell from '@/components/layout/shop-shell';

export const metadata: Metadata = { title: 'Brand' };

export default function CreatorNotFound() {
  return (
    <ShopShell header={<Header shop="women" />} footer={<Footer />}>
      <PageUnavailable />
    </ShopShell>
  );
}
