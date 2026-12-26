import CategoryLink from '@/components/listing/category-link';
import LinkRow from '@/components/listing/link-row';
import CarouselHeading from '@/components/ui/carousel-heading';
import FollowPill from '@/components/ui/follow-pill';
import ScrollCarousel from '@/components/ui/scroll-carousel';
import TitleCard from '@/components/ui/title-card';
import type { InfoView } from '@/lib/data/info-types';
import { atWidth } from '@/lib/utils/picture';
import titlePictures from '@/seed/explore/title-pictures.json';
import BrandIndex from './brand-index';

const PICTURES = titlePictures.map((picture) => atWidth(picture, 400));

export default function BrandsPage({ view, path }: { view: Extract<InfoView, { kind: 'brands' }>; path: string }) {
  return (
    <main id="main-content" className="brands-page" tabIndex={-1}>
      <div className="page-title">
        <TitleCard title="Brands," second="A to Z" line="Every name we carry, in one place." pictures={PICTURES} />
      </div>
      <div className="brands-page__tabs">
        <LinkRow label="Brand lists">
          {view.tabs.map((tab) => (
            <li key={tab.href}>
              <CategoryLink
                className="category-link"
                href={tab.href}
                aria-current={tab.href === path ? 'page' : undefined}
              >
                {tab.text}
              </CategoryLink>
            </li>
          ))}
        </LinkRow>
      </div>
      {view.popular.length > 0 && (
        <section className="brands-page__popular">
          <CarouselHeading
            title="Follow the brands you like"
            subtitle="We’ll show you more from them first, including new items and collections."
            info={false}
          />
          <ScrollCarousel
            label="a carousel of brands"
            items={view.popular.map((brand) => ({
              key: brand.name,
              node: (
                <article className="brand-card bitten">
                  <a href={brand.href}>
                    <span className="brand-card__name">{brand.name}</span>
                    <span className="brand-card__count">
                      {brand.products} {brand.products === 1 ? 'item' : 'items'}
                    </span>
                  </a>
                  <div className="bite">
                    <FollowPill name={brand.name} kind="brand" className="pill--small" />
                  </div>
                </article>
              ),
            }))}
          />
        </section>
      )}
      <BrandIndex sections={view.sections} />
    </main>
  );
}
