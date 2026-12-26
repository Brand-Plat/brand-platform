import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import ExplorePage from '@/components/explore/explore-page';
import Footer from '@/components/layout/footer/footer';
import Header from '@/components/layout/header/header';
import MoreLinks from '@/components/layout/more-links';
import { NOT_FOUND_TITLE } from '@/components/layout/shop-not-found';
import ShopShell from '@/components/layout/shop-shell';
import ListingRoute from '@/components/listing/listing-route';
import RecommendationsInfo from '@/components/ui/recommendations-info';
import { getDevice } from '@/lib/auth/device';
import { getExplore } from '@/lib/data/explore';
import { localSections, withSiteHrefs } from '@/lib/data/links';
import { getListing, savedSearch } from '@/lib/data/listings';
import { searchOf } from '@/lib/utils/search';
import { themeOf } from '@/lib/utils/theme';

type Props = {
  params: Promise<{ brand: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

async function load({ params, searchParams }: Props) {
  const brand = decodeURIComponent((await params).brand);
  const explore = getExplore(brand, (await getDevice()).phone);
  if (!explore || explore.hero || explore.rows.length) return { brand, explore, listing: null };
  const query = await searchParams;
  const search = searchOf(query).toString();
  const at = (s: string) => getListing(explore.path, Number(query.p) || 1, s);
  return {
    brand,
    explore,
    listing: at(search) ?? at([savedSearch(explore.path).slice(1), search].filter(Boolean).join('&')),
  };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  return { title: (await load(props)).explore?.title ?? NOT_FOUND_TITLE };
}

export default async function ExploreRoute(props: Props) {
  const { brand, explore, listing } = await load(props);
  if (!explore) notFound();
  if (listing?.moved) redirect(listing.moved);
  if (listing) return <ListingRoute listing={listing} theme={themeOf(`/explore/${brand}/`)} />;
  const { phone } = await getDevice();
  const page = withSiteHrefs(explore);
  const shop = page.path.endsWith('-kids/') ? 'kids' : page.path.endsWith('-men/') ? 'men' : 'women';
  return (
    <ShopShell
      header={<Header shop={shop} />}
      footer={<Footer />}
      appBanner={phone}
      theme={themeOf(`/explore/${brand}/`)}
    >
      <ExplorePage page={page} />
      <MoreLinks sections={localSections(explore.linkGroups)} />
      <RecommendationsInfo />
    </ShopShell>
  );
}
