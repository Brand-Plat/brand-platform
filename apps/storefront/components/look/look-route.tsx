import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Footer from '@/components/layout/footer/footer';
import Header from '@/components/layout/header/header';
import MoreLinks from '@/components/layout/more-links';
import ShopShell from '@/components/layout/shop-shell';
import LookPage from '@/components/look/look-page';
import type { Look } from '@/components/look/types';
import { getDevice } from '@/lib/auth/device';
import links from '@/seed/looks/more-links.json';

export const lookMetadata: Metadata = { title: 'Brand Outfits' };

async function backFor(look: Look) {
  const request = await headers();
  const referrer = request.get('referer');
  let internal = false;
  try {
    internal = !!referrer && new URL(referrer).host === request.get('host');
  } catch {}
  return internal
    ? { label: 'Back', target: null }
    : { label: 'See every outfit', target: look.shop === 'men' ? '/get-the-look-men' : '/get-the-look-women' };
}

export async function renderLook(look: Look) {
  const men = look.shop === 'men';
  const { phone } = await getDevice();
  return (
    <ShopShell header={<Header shop={men ? 'men' : 'women'} />} footer={<Footer />} appBanner={phone}>
      <LookPage look={look} back={await backFor(look)} />
      <MoreLinks brands={links.brands} />
    </ShopShell>
  );
}
