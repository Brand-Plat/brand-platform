import type { Product, ShowstopperTile } from '@/components/home/types';
import CategoryLink from '@/components/listing/category-link';
import LinkRow from '@/components/listing/link-row';
import FollowPill from '@/components/ui/follow-pill';
import PageHero from '@/components/ui/page-hero';
import { keyed } from '@/lib/utils/keyed';
import { ProductsRow, type RowLook, StoryRow } from './brand-row';

/** A banner as the converter reads it; Designer banners also have their own link, the opening one the brand's name. */
export type Banner = {
  title: string;
  subtitle: string | null;
  description?: string | null;
  image: { alt: string; wide: string; narrow: string } | null;
  cta?: { text: string; label: string | null; href: string } | null;
  href?: string;
  heading?: string;
  lowLogo?: boolean;
} & Pick<ShowstopperTile, 'look' | 'focus' | 'zoom' | 'phoneFocus' | 'text' | 'words'>;

export type ExploreRow =
  | { kind: 'products'; banner: Banner & { id: string | null }; products: Product[] }
  | {
      kind: 'story';
      href: string;
      title: string;
      subtitle: string | null;
      text: string | null;
      cta: string | null;
      image: { alt: string; src: string };
      stream: string | null;
    };
export type Explore = {
  path: string;
  name: string;
  title: string;
  hero: Banner | null;
  designer?: boolean;
  chips: { label: string; links: { text: string; href: string }[] } | null;
  rows: ExploreRow[];
};

export default function ExplorePage({ page }: { page: Explore }) {
  const { hero, chips } = page;
  const follow = <FollowPill name={page.name} kind="brand" />;
  const rows = page.rows.filter((row) => row.kind === 'story' || row.products.length > 0);
  let photos = 0;
  let stories = 0;
  const nextLook = (banner: Banner): RowLook => {
    const turn = photos++;
    return page.designer || turn % 2 || banner.look === 'lookbook' ? { kind: 'lookbook' } : { kind: 'banner' };
  };
  return (
    <main id="main-content" className="brand-page" tabIndex={-1}>
      <PageHero
        title={hero?.heading ?? hero?.title ?? page.name}
        image={hero?.image ?? null}
        lowLogo={hero?.lowLogo}
        action={follow}
      />
      {chips && (
        <div className="brand-links">
          <LinkRow label={chips.label}>
            {chips.links.map((link) => (
              <li key={link.href}>
                <CategoryLink className="category-link" href={link.href}>
                  {link.text}
                </CategoryLink>
              </li>
            ))}
          </LinkRow>
        </div>
      )}
      {keyed(rows, (row) => (row.kind === 'story' ? row.href : (row.banner.id ?? row.banner.title))).map(
        ({ key, item: row }) =>
          row.kind === 'story' ? (
            <StoryRow key={key} row={row} flipped={stories++ % 2 === 1} brand={page.name} />
          ) : (
            <ProductsRow
              key={key}
              row={row}
              look={row.banner.image ? nextLook(row.banner) : { kind: 'lookbook' }}
              brand={page.name}
            />
          ),
      )}
    </main>
  );
}
