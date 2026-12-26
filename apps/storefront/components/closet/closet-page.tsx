import '@/styles/creator-page.css';
import { Suspense } from 'react';
import ClosetFilterBar from '@/components/closet/closet-filter-bar';
import { CreatorWho } from '@/components/creator/creator-header';
import SuggestedCreators from '@/components/creator/suggested-creators';
import type { CreatorProfile } from '@/components/creator/types';
import { Icon } from '@/components/icons/icon';
import FollowPill from '@/components/ui/follow-pill';
import ProductCard from '@/components/ui/product-card';
import { siteHref } from '@/lib/data/links';
import type { ClosetMatchable } from '@/lib/utils/closet-filters';
import type { FilterButton, Selection } from '@/lib/utils/filter-query';
import type { Closet, ClosetPageData } from './types';

function Pager({ closet, page, query }: { closet: Closet; page: ClosetPageData; query: string }) {
  const base = `/creator/${closet.id}/items?collection=${closet.collection}${query ? `&${query}` : ''}`;
  return (
    <nav className="catalog-pages" aria-label="Navigate between pages">
      <PageLink href={page.prev && `${base}&b=${page.prev}`} label="previous page" icon="chevronLeft" />
      <span aria-live="polite">{page.label}</span>
      <PageLink href={page.next && `${base}&a=${page.next}`} label="next page" icon="chevronRight" />
    </nav>
  );
}

function PageLink({ href, label, icon }: { href: string | null; label: string; icon: 'chevronLeft' | 'chevronRight' }) {
  return href ? (
    <a className="round" href={href} aria-label={label}>
      <Icon name={icon} className="" />
    </a>
  ) : (
    <button className="round" type="button" disabled aria-label={label}>
      <Icon name={icon} className="" />
    </button>
  );
}

export default function ClosetPage({
  closet,
  profile,
  wall,
  page,
  filters,
  items,
  selection,
  query,
}: {
  closet: Closet;
  profile: Pick<CreatorProfile, 'avatar' | 'bio' | 'postsLabel' | 'counts'>;
  wall: string[][];
  page: ClosetPageData;
  filters: FilterButton[];
  items: ClosetMatchable[];
  selection: Selection;
  query: string;
}) {
  const { creator } = closet;
  return (
    <main id="main-content" tabIndex={-1} className="closet">
      <header className="profile">
        <div className="profile__cover closet-top bitten">
          <div className="closet-top__words">
            <h1 className="page-hero__title">{closet.heading}</h1>
            <p>Every piece {creator.name} wears, hanger by hanger</p>
          </div>
          <div className="closet-top__wall" aria-hidden="true">
            {wall.map((column) => (
              <ul key={column[0]}>
                {column.map((src) => (
                  <li key={src}>
                    <img src={src} alt="" />
                  </li>
                ))}
              </ul>
            ))}
          </div>
          <div className="bite">
            <FollowPill name={creator.name} />
          </div>
        </div>
        <CreatorWho
          creator={profile}
          name={
            <a className="profile__name" href={creator.href}>
              {creator.name}
            </a>
          }
        />
      </header>
      <Suspense>
        <ClosetFilterBar collection={closet.collection} filters={filters} items={items} applied={selection} />
      </Suspense>
      <ul className="closet__items" role="list">
        {page.products.map((product) => (
          <li key={product.sku}>
            <ProductCard product={{ ...product, href: siteHref(product.href) }} />
          </li>
        ))}
      </ul>
      {page.label && <Pager closet={closet} page={page} query={query} />}
      {closet.suggested.length > 0 && <SuggestedCreators title={closet.suggestedTitle} creators={closet.suggested} />}
    </main>
  );
}
