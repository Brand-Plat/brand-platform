import { Banner } from '@/components/info/blocks';
import { getSlot } from '@/lib/data/content-pages';

/** The banner under a home page's first photo, while the team has a campaign scheduled for it. */
export default async function CampaignBanner() {
  const campaign = await getSlot('home-hero');
  if (!campaign) return null;
  const banner = campaign.blocks.find((b) => b.blockType === 'banner')?.data;
  const line = campaign.blocks.find((b) => b.blockType === 'text')?.data.text;
  return (
    <Banner
      data={{ title: campaign.title, ...banner, href: `/p/${campaign.slug}/` }}
      line={typeof line === 'string' && line.length <= 140 ? line : null}
    />
  );
}
