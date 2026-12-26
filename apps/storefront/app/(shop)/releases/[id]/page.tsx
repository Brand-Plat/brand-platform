import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { Product } from '@/components/home/types';
import Footer from '@/components/layout/footer/footer';
import Header from '@/components/layout/header/header';
import MoreLinks from '@/components/layout/more-links';
import { NOT_FOUND_TITLE } from '@/components/layout/shop-not-found';
import ShopShell from '@/components/layout/shop-shell';
import ReleasePage from '@/components/releases/release-page';
import RecommendationsInfo from '@/components/ui/recommendations-info';
import { getDevice } from '@/lib/auth/device';
import { lastShop } from '@/lib/data/last-shop';
import { localSections } from '@/lib/data/links';
import { withLive } from '@/lib/data/live';
import { getRelease } from '@/lib/data/releases';
import { storyHref } from '@/lib/data/stand-ins';
import type { ReleaseBlock } from '@/lib/data/types';
import { localizeMarkup } from '@/lib/utils/markup';

type Props = { params: Promise<{ id: string }> };

async function load({ params }: Props) {
  const { id } = await params;
  const release = getRelease(decodeURIComponent(id));
  return release && withLive(release);
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const release = await load(props);
  return { title: release ? release.title : NOT_FOUND_TITLE };
}

export default async function ReleaseRoute(props: Props) {
  const release = await load(props);
  if (!release) notFound();
  const { phone } = await getDevice();
  const shop = (products: Product[]) => products.map((p) => ({ ...p, href: storyHref(p.href) }));
  const page = {
    ...release,
    blocks: release.blocks.map((b): ReleaseBlock => {
      switch (b.type) {
        case 'products':
          return { ...b, products: shop(b.products), cta: b.cta && { ...b.cta, href: storyHref(b.cta.href) } };
        case 'highlight':
          return { ...b, products: shop(b.products) };
        case 'pick':
          return { ...b, product: b.product && shop([b.product])[0]! };
        case 'text':
          return { ...b, html: localizeMarkup(b.html, storyHref) };
        case 'ribbon':
        case 'brand':
          return { ...b, href: storyHref(b.href) };
        case 'more':
          return { ...b, stories: b.stories.map((s) => ({ ...s, href: storyHref(s.href) })) };
        default:
          return b;
      }
    }),
  };
  return (
    <ShopShell header={<Header shop={await lastShop()} />} footer={<Footer />} appBanner={phone}>
      <ReleasePage page={page} />
      <MoreLinks sections={localSections(release.linkGroups)} />
      <RecommendationsInfo />
    </ShopShell>
  );
}
