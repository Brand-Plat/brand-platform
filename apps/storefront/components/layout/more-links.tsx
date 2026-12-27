import ArrowRightIcon from '@/components/icons/arrow-right-icon';
import CategoryLink from '@/components/listing/category-link';
import PillText from '@/components/ui/pill-text';
import { buttonText } from '@/lib/data/button-text';
import { siteHref } from '@/lib/data/links';
import { brandNames } from '@/lib/utils/brand-names';
import { keyed } from '@/lib/utils/keyed';

/** One link in the lists: its text, and a longer title for the tooltip. */
export type MoreLink = { title: string; link: string; text: string };

/** One list above the footer: its heading, an optional "see all" link beside it, and its links. */
export type MoreLinksSection = { title: string; more: { text: string; href: string } | null; links: MoreLink[] };

const ALL_BRANDS = { text: 'Discover all Brands', href: '/brands/' };

const LINES: Record<string, string> = {
  'More Brands': 'From everyday staples to designer names',
  // biome-ignore lint/style/useNamingConvention: it is a list's heading, as the saved pages write it.
  Trends: 'What everyone’s searching for right now',
};
const MOST = 28;
function Section({ title, more, links, onCategory }: MoreLinksSection & { onCategory: boolean }) {
  const linkOf = (item: MoreLink) => {
    const href = siteHref(item.link);
    if (!onCategory)
      return (
        <a title={item.title} href={href}>
          {item.text}
        </a>
      );
    return (
      <CategoryLink title={item.title} href={href}>
        {item.text}
      </CategoryLink>
    );
  };
  const shown = (title === 'More Brands' ? brandNames(links) : links).slice(0, MOST);
  return (
    <section className="more-links__section">
      <div className="section-heading">
        <div className="section-heading__words">
          <h2 className="section-title">{title}</h2>
          {LINES[title] && <p className="section-heading__line">{LINES[title]}</p>}
        </div>
        {more && (
          <div className="section-heading__side">
            <a className="pill pill--small" aria-label={more.text} href={siteHref(more.href)}>
              <PillText>{buttonText(more.text)}</PillText>
              <span className="pill__arrow">
                <ArrowRightIcon />
              </span>
            </a>
          </div>
        )}
      </div>
      <ul className="more-links__list">
        {keyed(shown, (item) => item.link).map(({ key, item }) => (
          <li key={key}>{linkOf(item)}</li>
        ))}
      </ul>
    </section>
  );
}

export default function MoreLinks({
  brands = [],
  sections,
  onCategory = false,
}: {
  brands?: MoreLink[];
  sections?: MoreLinksSection[];
  onCategory?: boolean;
}) {
  const lists = (sections ?? [{ title: 'More Brands', more: ALL_BRANDS, links: brands }]).filter(
    (section) => section.title !== 'More Inspiration',
  );
  if (lists.length === 0) return null;
  return (
    <div className="more-links">
      {lists.map((section) => (
        <Section key={section.title} {...section} onCategory={onCategory} />
      ))}
    </div>
  );
}
