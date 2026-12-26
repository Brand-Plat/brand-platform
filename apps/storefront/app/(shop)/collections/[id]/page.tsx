import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import CollectionPage from '@/components/collection/collection-page';
import Footer from '@/components/layout/footer/footer';
import Header from '@/components/layout/header/header';
import MoreLinks from '@/components/layout/more-links';
import { NOT_FOUND_TITLE } from '@/components/layout/shop-not-found';
import ShopShell from '@/components/layout/shop-shell';
import RecommendationsInfo from '@/components/ui/recommendations-info';
import site from '@/content/site.json';
import { getDevice } from '@/lib/auth/device';
import { getCollection } from '@/lib/data/collections';
import { lastShop } from '@/lib/data/last-shop';
import { localSections, withSiteHrefs } from '@/lib/data/links';
import { searchOf } from '@/lib/utils/search';
import { themeOf } from '@/lib/utils/theme';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

async function load({ params, searchParams }: Props) {
  const id = decodeURIComponent((await params).id);
  return { id, collection: getCollection(id, searchOf(await searchParams).toString()) };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { collection } = await load(props);
  return { title: collection ? (collection.title ?? site.collectionTitle) : NOT_FOUND_TITLE };
}

export default async function CollectionRoute(props: Props) {
  const { id, collection } = await load(props);
  if (!collection) notFound();
  const { phone } = await getDevice();
  return (
    <ShopShell
      header={<Header shop={await lastShop()} />}
      footer={<Footer />}
      appBanner
      theme={themeOf(`/collections/${id}/`)}
    >
      <CollectionPage collection={withSiteHrefs(collection)} phone={phone} />
      <MoreLinks sections={localSections(collection.linkGroups)} />
      <RecommendationsInfo />
    </ShopShell>
  );
}
