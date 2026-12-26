import MoreLinks from '@/components/layout/more-links';
import { PhoneAreas } from '@/components/layout/phone-only';
import RecommendationsInfo from '@/components/ui/recommendations-info';
import TitleCard from '@/components/ui/title-card';
import LandingBlocks from './landing-blocks';
import { picturesOf } from './pictures';
import type { LandingContent } from './types';
import '@/styles/landing.css';

const TITLES = ['hero-slider', 'text'];
const CARRIES = ['showstopper', 'immersive-story'];

/**
 * A landing page (New in, Seasonal edit, Boards, Gift ideas…): its heading,
 * its blocks, then the lists of links. The shop's frame around it is the
 * route's ShopShell.
 */
export default function LandingPage({
  page,
  phone,
  shop,
  storyPages = 1,
}: {
  page: LandingContent;
  phone: boolean;
  shop: 'women' | 'men' | 'kids';
  storyPages?: number;
}) {
  const { heading, blocks, phoneAreas, linkGroups } = page;
  const opens = blocks[0]?.type ?? 'empty';
  return (
    <>
      {phone && phoneAreas !== null && <PhoneAreas shop={shop} active={phoneAreas} />}
      <main className="landing" id="main-content" tabIndex={-1}>
        {heading && TITLES.includes(opens) && <h1 className="brand-sr-only">{heading.text}</h1>}
        {heading && !TITLES.includes(opens) && !CARRIES.includes(opens) && (
          <div className="landing-title">
            <TitleCard title={heading.text} line={heading.subtitle} pictures={picturesOf(blocks)} />
          </div>
        )}
        <LandingBlocks blocks={blocks} heading={heading} storyPages={storyPages} />
      </main>
      <MoreLinks sections={linkGroups} />
      <RecommendationsInfo />
    </>
  );
}
