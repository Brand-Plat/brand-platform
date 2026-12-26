import { cookies } from 'next/headers';
import Footer from '@/components/layout/footer/footer';
import MoreLinks, { type MoreLink } from '@/components/layout/more-links';
import { PhoneAppBanner, PhoneAreas } from '@/components/layout/phone-only';
import ShopShell from '@/components/layout/shop-shell';
import TopStrip from '@/components/layout/top-strip';
import RecommendationsInfo from '@/components/ui/recommendations-info';
import { isSignedIn } from '@/lib/auth/session';
import { withSiteHrefs } from '@/lib/data/links';
import { withStandIns } from '@/lib/data/stand-ins';
import type { Shop } from '@/lib/utils/shop';
import { readVisit, seededRandom, VISIT_COOKIE } from '@/lib/utils/visit';
import kids from '@/seed/home/kids.json';
import men from '@/seed/home/men.json';
import women from '@/seed/home/women.json';
import CampaignBanner from './campaign-banner';
import ClubHero from './club-hero';
import HomeTiles from './home-tiles';
import { orderForVisit, rotateFeed } from './rotate';
import type { FeedTile } from './types';

type HomeContent = { heading: string; tiles: FeedTile[]; moreLinks: { brands: MoreLink[]; inspiration: MoreLink[] } };

const content = { women, men, kids } as unknown as Record<Shop, HomeContent>;

export default async function HomePage({ shop }: { shop: Shop }) {
  const visit = readVisit((await cookies()).get(VISIT_COOKIE)?.value);
  const personalised = !visit.first || (await isSignedIn());
  const home = content[shop];
  const tiles = withStandIns(withSiteHrefs(home.tiles));
  return (
    <ShopShell
      header={
        <>
          <TopStrip />
          <PhoneAppBanner />
          <ClubHero shop={shop} />
          <CampaignBanner />
        </>
      }
      belowHeader={<PhoneAreas shop={shop} active="Fashion" />}
      footer={<Footer />}
      assistant
    >
      <main id="main-content" tabIndex={-1}>
        <h1 className="brand-sr-only">{home.heading}</h1>
        <div className="feed">
          <HomeTiles tiles={rotateFeed(orderForVisit(tiles, seededRandom(visit.seed), personalised))} />
        </div>
      </main>
      <RecommendationsInfo />
      <MoreLinks brands={home.moreLinks.brands} />
    </ShopShell>
  );
}
