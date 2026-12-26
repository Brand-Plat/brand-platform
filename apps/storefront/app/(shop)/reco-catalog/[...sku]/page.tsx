import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Footer from '@/components/layout/footer/footer';
import Header from '@/components/layout/header/header';
import { NOT_FOUND_TITLE } from '@/components/layout/shop-not-found';
import ShopShell from '@/components/layout/shop-shell';
import SimilarItemsPage from '@/components/reco/similar-items-page';
import RecommendationsInfo from '@/components/ui/recommendations-info';
import { lastShop } from '@/lib/data/last-shop';
import { withSiteHrefs } from '@/lib/data/links';
import { getRecoSection, type RecoSection } from '@/lib/data/reco-sections';
import { getSimilar } from '@/lib/data/similar';
import type { Shop } from '@/lib/utils/shop';

type Props = { params: Promise<{ sku: string[] }> };

async function load({ params }: Props): Promise<(RecoSection & { shop: Shop }) | null> {
  const [first = '', token = ''] = (await params).sku;
  if (first === 'self') {
    const shop = await lastShop();
    const section = getRecoSection(token, shop);
    return section && { ...section, shop };
  }
  const similar = getSimilar(decodeURIComponent(first));
  return similar && { title: 'Similar items', subtitle: 'How about these?', products: similar, shop: 'women' };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  return { title: (await load(props)) ? 'Brand' : NOT_FOUND_TITLE };
}

export default async function RecoCatalogRoute(props: Props) {
  const page = await load(props);
  if (!page) notFound();
  return (
    <ShopShell header={<Header shop={page.shop} />} footer={<Footer />}>
      <SimilarItemsPage products={withSiteHrefs(page.products)} title={page.title} subtitle={page.subtitle} />
      <RecommendationsInfo />
    </ShopShell>
  );
}
