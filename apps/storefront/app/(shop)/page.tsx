import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import Welcome, { type WelcomeContent } from '@/components/home/welcome';
import Footer from '@/components/layout/footer/footer';
import Header from '@/components/layout/header/header';
import MoreLinks, { type MoreLink } from '@/components/layout/more-links';
import ShopShell from '@/components/layout/shop-shell';
import { SHOP_COOKIE } from '@/lib/utils/visit';
import welcome from '@/seed/home/welcome.json';

const content = welcome as WelcomeContent & { moreLinks: { brands: MoreLink[]; inspiration: MoreLink[] } };

export const metadata: Metadata = { title: welcome.title, description: welcome.description };

export default async function Home() {
  const shop = (await cookies()).get(SHOP_COOKIE)?.value;
  if (shop === 'women' || shop === 'men' || shop === 'kids') redirect(`/${shop}-home`);
  return (
    <ShopShell header={<Header shop="general" />} footer={<Footer />} appBanner assistant>
      <main id="main-content" tabIndex={-1}>
        <Welcome content={content} />
      </main>
      <MoreLinks brands={content.moreLinks.brands} />
    </ShopShell>
  );
}
