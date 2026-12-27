import { keyed } from '@/lib/utils/keyed';
import '@/styles/creator-page.css';
import OutfitCard from '@/components/get-the-look/outfit-card';
import LookBackButton from '@/components/look/look-back-button';
import LookGallery from '@/components/look/look-gallery';
import CarouselHeading from '@/components/ui/carousel-heading';
import FollowPill from '@/components/ui/follow-pill';
import ScrollCarousel from '@/components/ui/scroll-carousel';
import { siteHref } from '@/lib/data/links';
import LookProductCard from './look-product-card';
import type { Look } from './types';

const LINES: Record<string, string> = { 'You might also like': 'More outfits in the same spirit' };

export default function LookPage({ look, back }: { look: Look; back: { label: string; target: string | null } }) {
  const { creator } = look;
  const creatorHref = siteHref(creator.href);
  return (
    <main id="main-content" className="look" tabIndex={-1}>
      <LookBackButton label={back.label} target={back.target} />
      <div className="look__top">
        <LookGallery media={look.gallery} creatorName={creator.name} withWishlist={look.kind === 'outfit'} />
        <section className="look__side" data-testid="outfit-view-shoppable-items">
          <div className="look__creator">
            <a href={creatorHref}>
              {creator.avatar && <img draggable={false} src={creator.avatar} alt="" />}
              <span>{creator.name}</span>
            </a>
            <FollowPill name={creator.name} className="pill--small" />
          </div>
          <h1 className="page-hero__title">Steal the look</h1>
          <p className="look__line">
            {look.products.length === 1
              ? 'One piece to shop from this outfit'
              : `${look.products.length} pieces to shop from this outfit`}
          </p>
          <ul role="list">
            {keyed(look.products, (product) => product.href).map(({ key, item: product }, i) => (
              <li key={key}>
                <LookProductCard product={product} href={siteHref(product.href)} id={`look-product-${i}`} />
              </li>
            ))}
          </ul>
        </section>
      </div>
      {look.carousels.map((carousel) => (
        <section key={carousel.title} className="look__more">
          <CarouselHeading
            title={carousel.title}
            subtitle={LINES[carousel.title] ?? 'New outfits, straight from their wardrobe'}
            info={false}
          />
          <ScrollCarousel
            label="a carousel of items"
            className="carousel--three"
            items={carousel.outfits.map((outfit, i) => ({
              key: `${outfit.href}-${i}`,
              node: (
                <OutfitCard
                  outfit={{
                    href: siteHref(outfit.href),
                    alt: outfit.alt,
                    label: outfit.label,
                    image: outfit.image ?? '',
                    items: outfit.items ?? 0,
                  }}
                  creator={{
                    name: outfit.creator?.name ?? creator.name,
                    href: siteHref(outfit.creator?.href ?? creator.href),
                    avatar: outfit.creator?.avatar ?? undefined,
                  }}
                  withCreator
                />
              ),
            }))}
          />
        </section>
      ))}
    </main>
  );
}
