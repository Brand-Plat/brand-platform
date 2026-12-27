import ChevronRightIcon from '@/components/icons/chevron-right-icon';
import CloseIcon from '@/components/icons/close-icon';
import { Icon } from '@/components/icons/icon';
import CategoryLink from '@/components/listing/category-link';
import ItemCount from '@/components/listing/item-count';
import LinkRow from '@/components/listing/link-row';
import type { Crumb, Listing } from '@/lib/data/types';
import { keyed } from '@/lib/utils/keyed';

function Breadcrumbs({ crumbs, back }: { crumbs: Crumb[]; back: Listing['back'] }) {
  return (
    <>
      {crumbs.length > 0 && (
        <nav className="catalog-crumbs" aria-label="Breadcrumbs" data-testid="breadcrumbs-nav">
          <ul role="list">
            {keyed(crumbs, (crumb) => crumb.href).map(({ key, item: c }, i) => (
              <li key={key}>
                <CategoryLink
                  data-testid="breadcrumbs-link"
                  href={c.href}
                  {...(i === crumbs.length - 1 ? { 'aria-current': 'page' as const } : {})}
                >
                  {c.name}
                </CategoryLink>
                {i < crumbs.length - 1 && <ChevronRightIcon className="catalog-crumbs__sep" />}
              </li>
            ))}
          </ul>
        </nav>
      )}
      {back && (
        <CategoryLink className="catalog-back" data-testid="breadcrumbs-back-button" href={back.href}>
          <Icon name="arrowLeft" title="Back" />
          {back.name}
        </CategoryLink>
      )}
    </>
  );
}

function Title({ title, reset, brand }: { title: string; reset?: string | undefined; brand?: Listing['titleBrand'] }) {
  if (reset)
    return (
      <h1 className="catalog-title" tabIndex={-1}>
        <span aria-hidden="true">‘</span>
        {title}
        <span aria-hidden="true">’</span>
        <CategoryLink
          className="catalog-title__clear"
          href={reset}
          aria-label="Reset search term"
          data-testid="catalog-title-search-clear"
        >
          <CloseIcon />
        </CategoryLink>
      </h1>
    );
  if (brand)
    return (
      <h1 className="catalog-title" tabIndex={-1}>
        <CategoryLink href={brand.href} title={brand.name}>
          {brand.name}
        </CategoryLink>
        {title.length > brand.name.length && (
          <span className="catalog-title__rest"> {title.slice(brand.name.length + 1)}</span>
        )}
      </h1>
    );
  return (
    <h1 className="catalog-title" tabIndex={-1}>
      {title}
    </h1>
  );
}

const COMMON = 8;

export default function ListingTop({
  listing,
  phone,
  clear,
}: {
  listing: Listing;
  phone: boolean;
  clear: string | null;
}) {
  const links = phone || !listing.tree?.length ? listing.chips : listing.chips.slice(0, COMMON);
  return (
    <div className="catalog-top">
      <Breadcrumbs crumbs={listing.breadcrumbs} back={listing.back} />
      <div className="catalog-top__row">
        <Title title={listing.title} reset={listing.query ? listing.path : undefined} brand={listing.titleBrand} />
        <ItemCount
          total={listing.total}
          clear={phone ? null : clear}
          info={!listing.empty}
          infoId="catalog-product-count-visibility-info"
        />
      </div>
      {links.length > 0 && (
        <LinkRow label="Categories">
          {keyed(links, (link) => link.href).map(({ key, item: c }) => (
            <li key={key}>
              <CategoryLink className="category-link" href={c.href} data-testid="category-tag-button">
                {c.name}
              </CategoryLink>
            </li>
          ))}
        </LinkRow>
      )}
    </div>
  );
}
