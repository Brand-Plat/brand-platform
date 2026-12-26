import HoverCard from '@/components/collection/hover-card';
import ItemCount from '@/components/listing/item-count';
import ListingBody from '@/components/listing/listing-body';
import NoResults from '@/components/listing/no-results';
import FollowPill from '@/components/ui/follow-pill';
import ListingFilters from '@/components/ui/listing-filters';
import PageHero from '@/components/ui/page-hero';
import type { Collection } from '@/lib/data/types';
import { buttonsOf, type FilterButton, selectedCount } from '@/lib/utils/filter-query';

function filterButtons({ facets, filters }: Collection): FilterButton[] {
  const all = buttonsOf(facets ?? []);
  const named = (label: string) =>
    all.find((b) => b.label === label) ??
    (label === 'Delivery' ? all.find((b) => b.label === 'Free delivery') : undefined);
  const own = filters.flatMap((label) => {
    const button = named(label);
    return button ? [{ ...button, label }] : [];
  });
  return [...own, ...all.filter((b) => !own.some((o) => o.id === b.id))];
}

export default function CollectionPage({ collection, phone }: { collection: Collection; phone: boolean }) {
  const { header, products, selection } = collection;
  const follow = header?.follow || header?.title;
  const buttons = filterButtons(collection);
  const chosenIn = (b: FilterButton) => selectedCount(b, selection);
  const chosen = buttons.reduce((n, b) => n + chosenIn(b), 0);
  const clear = chosen ? collection.path : null;
  const extra = (b: FilterButton) => !collection.filters.includes(b.label);
  const shown = buttons.filter((b) => !extra(b) || collection.allFilters !== false || chosenIn(b));
  return (
    <main id="main-content" className="collection-page" tabIndex={-1}>
      <PageHero
        title={header ? header.title : 'Selected for you'}
        line={header?.subtitle}
        text={header?.description}
        image={header?.image ?? null}
        lowLogo={header?.lowLogo}
        action={follow && <FollowPill name={follow} kind="brand" />}
        aside={<ItemCount total={products.length} clear={phone ? null : clear} info />}
      />
      <div className="catalog">
        <ListingBody
          tree={null}
          filters={
            shown.length > 0 && (
              <ListingFilters
                buttons={shown}
                more={shown.filter((b) => extra(b) && !chosenIn(b)).map((b) => b.id)}
                quick={shown.filter((b) => !extra(b)).map((b) => b.id)}
                selection={selection}
                base=""
                clear={clear}
                phone={phone}
              />
            )
          }
        >
          {products.length === 0 ? (
            <NoResults reset={collection.path} others={[]} />
          ) : (
            <ul className="catalog-grid" role="list">
              {products.map((product) => (
                <li key={product.sku}>
                  <HoverCard product={product} phone={phone} />
                </li>
              ))}
            </ul>
          )}
        </ListingBody>
      </div>
    </main>
  );
}
