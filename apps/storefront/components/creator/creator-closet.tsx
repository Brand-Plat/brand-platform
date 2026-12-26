import ClosetFilter from '@/components/creator/closet-filter';
import CarouselHeading from '@/components/ui/carousel-heading';
import { siteHref, withSiteHrefs } from '@/lib/data/links';
import type { Closet } from './types';

export default function CreatorCloset({ closet }: { closet: Closet }) {
  return (
    <section className="creator-closet" data-testid="creator-product-carousel">
      <CarouselHeading
        title={closet.title}
        subtitle="The pieces behind the outfits, all yours to shop"
        info={false}
        cta={closet.fullHref ? { text: 'Full closet', href: siteHref(closet.fullHref) } : null}
      />
      <ClosetFilter closet={withSiteHrefs(closet)} />
    </section>
  );
}
