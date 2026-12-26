import Footer from '@/components/layout/footer/footer';
import Header from '@/components/layout/header/header';
import MoreLinks from '@/components/layout/more-links';
import ShopShell from '@/components/layout/shop-shell';
import ListingPage from '@/components/listing/listing-page';
import { getDevice } from '@/lib/auth/device';
import { localSections } from '@/lib/data/links';
import type { Listing } from '@/lib/data/types';

/** A product listing as a whole page: in the shop's frame, with its lists of links after it. */
export default async function ListingRoute({ listing, theme }: { listing: Listing; theme?: string }) {
  const { phone } = await getDevice();
  const sections = localSections(listing.linkGroups);
  return (
    <ShopShell header={<Header shop={listing.shop} onCategory />} footer={<Footer />} appBanner theme={theme} assistant>
      <ListingPage listing={listing} phone={phone} />
      {sections.length > 0 && <MoreLinks sections={sections} onCategory />}
    </ShopShell>
  );
}
