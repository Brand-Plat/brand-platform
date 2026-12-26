import CarouselHeading from '@/components/ui/carousel-heading';
import FollowPill from '@/components/ui/follow-pill';
import ScrollCarousel from '@/components/ui/scroll-carousel';
import OutfitCard from './outfit-card';
import type { GetTheLookData } from './types';

export default function Spotlight({
  data,
  creatorId,
  outfitIds,
}: {
  data: GetTheLookData;
  creatorId: string;
  outfitIds: string[];
}) {
  const creator = data.creators[creatorId];
  return (
    <section className="looks__spotlight">
      <CarouselHeading
        title="One to watch"
        subtitle={`${creator!.name} and the outfits everyone keeps saving`}
        info={false}
        cta={{ text: 'View profile', href: creator!.href }}
      />
      <ScrollCarousel
        label="a carousel of items"
        items={outfitIds.map((id) => ({
          key: id,
          node: <OutfitCard outfit={data.outfits[id]!} creator={creator!} withCreator={false} />,
        }))}
      />
      <div className="looks__follow">
        <FollowPill name={creator!.name} />
        <p>{creator!.name}</p>
      </div>
    </section>
  );
}
