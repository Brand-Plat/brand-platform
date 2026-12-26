import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import CreatorPage from '@/components/creator/creator-page';
import Footer from '@/components/layout/footer/footer';
import Header from '@/components/layout/header/header';
import ShopShell from '@/components/layout/shop-shell';
import { getDevice } from '@/lib/auth/device';
import { getCreator } from '@/lib/data/creators';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const creator = await getCreator((await params).id);
  if (!creator) notFound();
  return creator.meta;
}

export default async function Creator({ params }: Props) {
  const creator = await getCreator((await params).id);
  if (!creator) notFound();
  const men = creator.shop === 'men';
  const { phone } = await getDevice();
  return (
    <ShopShell header={<Header shop={men ? 'men' : 'women'} />} footer={<Footer />}>
      <CreatorPage creator={creator} phone={phone} />
    </ShopShell>
  );
}
