import type { ReactNode } from 'react';
import { PhoneAreas } from '@/components/layout/phone-only';
import ShopShell from '@/components/layout/shop-shell';
import RecommendationsInfo from '@/components/ui/recommendations-info';
import { getDevice } from '@/lib/auth/device';
import GetTheLook from './get-the-look';
import type { GetTheLookData } from './types';

export default async function GetTheLookPage({
  data,
  shop,
  style,
  header,
  footer,
}: {
  data: GetTheLookData;
  shop: 'women' | 'men';
  style: string | string[] | undefined;
  header: ReactNode;
  footer: ReactNode;
}) {
  const { phone } = await getDevice();
  return (
    <ShopShell header={header} footer={footer} belowHeader={<PhoneAreas shop={shop} active="Steal the look" />}>
      <GetTheLook data={data} style={typeof style === 'string' ? style : 'style_all'} phone={phone} />
      <RecommendationsInfo />
    </ShopShell>
  );
}
