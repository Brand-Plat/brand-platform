import '@/styles/seo-teaser.css';
import ChevronLeftIcon from '@/components/icons/chevron-left-icon';
import ChevronRightIcon from '@/components/icons/chevron-right-icon';
import CategoryLink from '@/components/listing/category-link';
import ListingBody from '@/components/listing/listing-body';
import { CategoryTree } from '@/components/listing/listing-sidebar';
import ListingTop from '@/components/listing/listing-top';
import NoResults from '@/components/listing/no-results';
import ProductTile from '@/components/listing/product-tile';
import SizeTip from '@/components/listing/size-tip';
import ListingFilters from '@/components/ui/listing-filters';
import RecommendationsInfo from '@/components/ui/recommendations-info';
import type { Listing, Part, SeoBlock } from '@/lib/data/types';
import { buttonsAsShown, selectedCount } from '@/lib/utils/filter-query';
import { keyed } from '@/lib/utils/keyed';

const pageHref = (listing: Listing, page: number) => {
  const [path, query = ''] = listing.href.split('?');
  const q = new URLSearchParams(query);
  const order = q.get('order');
  const dir = q.get('dir');
  q.delete('order');
  q.delete('dir');
  if (page > 1) q.set('p', String(page));
  if (dir) q.set('dir', dir);
  if (order) q.set('order', order);
  const s = q.toString().replace(/%2C/g, ',').replace(/%7E/gi, '~');
  return `${path}${s ? `?${s}` : ''}`;
};

function PageButton({ dir, href }: { dir: 'previous' | 'next'; href: string | null }) {
  const label = `${dir} page`;
  const icon = dir === 'previous' ? <ChevronLeftIcon /> : <ChevronRightIcon />;
  return href ? (
    <CategoryLink className="round" href={href} aria-label={label} title={label} data-testid={`pagination-${dir}`}>
      {icon}
    </CategoryLink>
  ) : (
    <button className="round" type="button" aria-label={label} title={label} disabled data-testid={`pagination-${dir}`}>
      {icon}
    </button>
  );
}

function Pagination({ listing }: { listing: Listing }) {
  const { page, pages } = listing;
  if (pages < 2) return null;
  return (
    <nav className="catalog-pages" aria-label="Navigate between pages">
      <PageButton dir="previous" href={page > 1 ? pageHref(listing, page - 1) : null} />
      <span aria-atomic="true" aria-live="polite">
        Page {page} of {pages}
      </span>
      <PageButton dir="next" href={page < pages ? pageHref(listing, page + 1) : null} />
    </nav>
  );
}

const textOf = (parts: Part[]) =>
  parts
    .map((part) => (typeof part === 'string' ? part : part.text))
    .join('')
    .slice(0, 40);
const renderParts = (parts: Part[]) =>
  keyed(parts, (part) => (typeof part === 'string' ? 'text' : part.href)).map(({ key, item: p }) =>
    typeof p === 'string' ? (
      p
    ) : (
      <CategoryLink key={key} href={p.href}>
        {p.text}
      </CategoryLink>
    ),
  );

function SeoTeaser({ blocks }: { blocks: SeoBlock[] }) {
  const groups: SeoBlock[][] = [];
  for (const b of blocks) {
    if (!groups.length || b.tag === 'h2' || b.tag === 'h3') groups.push([]);
    groups.at(-1)!.push(b);
  }
  return (
    <section className="category-text" aria-label="About this category">
      {keyed(groups, (group) => group[0]?.tag ?? '').map(({ key: groupKey, item: group }) => (
        <div key={groupKey}>
          {keyed(group, (block) => block.tag).map(({ key, item: b }) =>
            b.tag === 'ul' ? (
              <ul key={key}>
                {keyed(b.items, (item) => textOf(item)).map(({ key: line, item }) => (
                  <li key={line}>{renderParts(item)}</li>
                ))}
              </ul>
            ) : (
              <b.tag key={key}>{renderParts(b.parts)}</b.tag>
            ),
          )}
        </div>
      ))}
    </section>
  );
}

const LINE = 740;
const widthOf = (label: string, chosen: number) => label.length * 7.4 + (chosen ? 90 : 62);

function filtersOf({ facets, sideFilters, quickFilters, selection }: Listing, phone: boolean) {
  const inOrder = buttonsAsShown(facets, sideFilters).map((button) => ({
    button,
    chosen: selectedCount(button, selection),
  }));
  const chosenFirst = inOrder.toSorted((a, b) => Number(b.chosen > 0) - Number(a.chosen > 0));
  let left = LINE;
  const more = chosenFirst
    .filter(({ button, chosen }) => {
      left -= widthOf(button.label, chosen);
      return left <= 0 && !chosen;
    })
    .map(({ button }) => button.id);
  return {
    buttons: (phone ? inOrder : chosenFirst).map((f) => f.button),
    more,
    quick: quickFilters.flatMap(({ label }) => inOrder.find((f) => f.button.label === label)?.button.id ?? []),
    chosen: inOrder.reduce((n, f) => n + f.chosen, 0),
  };
}

export default function ListingPage({ listing, phone }: { listing: Listing; phone: boolean }) {
  const { chosen, ...filters } = filtersOf(listing, phone);
  const sizes = filters.buttons.find((b) => b.facets.some((f) => f.key === 'sizes'));
  const { brandPage } = listing;
  const clear =
    !chosen || listing.query
      ? null
      : !brandPage
        ? listing.path + listing.search
        : chosen > (listing.selection.values.brands ?? []).length
          ? brandPage
          : null;
  return (
    <>
      {sizes && <SizeTip filter={sizes.id} />}
      <main className="catalog" id="main-content">
        <ListingTop listing={listing} phone={phone} clear={clear} />
        <ListingBody
          tree={!phone && listing.tree?.length ? <CategoryTree nodes={listing.tree} /> : null}
          filters={
            <ListingFilters
              key={listing.path}
              {...filters}
              selection={listing.selection}
              base={listing.search}
              path={listing.path}
              clear={clear}
              phone={phone}
            />
          }
        >
          {listing.empty ? (
            <NoResults reset={listing.empty.reset} others={listing.empty.others} />
          ) : (
            <>
              <h2 className="brand-sr-only">{listing.heading}</h2>
              <ul className="catalog-grid" role="list">
                {listing.tiles.map((tile, i) => (
                  <ProductTile key={tile.slug} tile={tile} index={i} phone={phone} />
                ))}
              </ul>
              <Pagination listing={listing} />
            </>
          )}
        </ListingBody>
      </main>
      <RecommendationsInfo search />
      {listing.seo && <SeoTeaser blocks={listing.seo} />}
    </>
  );
}
