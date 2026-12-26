import ArrowRightIcon from '@/components/icons/arrow-right-icon';
import PillText from '@/components/ui/pill-text';
import { buttonText } from '@/lib/data/button-text';

/**
 * The link cut into a photo's corner: a pill with its text, or only the arrow when it has none.
 * On phones it is always the arrow, at the left, clear of the logos the
 * campaign pictures carry along their lower edge.
 */
export default function BiteLink({
  href,
  cta,
  title,
  scrollId,
  left = false,
}: {
  href: string;
  cta: string | null;
  title: string;
  scrollId?: string | undefined;
  left?: boolean;
}) {
  return (
    <div className={`bite${left ? ' bite--left' : ''}`}>
      {cta ? (
        <a href={href} className="pill bite__link" aria-label={`${cta}, ${title}`} data-scroll-id={scrollId}>
          <PillText className="bite__text">{buttonText(cta)}</PillText>
          <span className="pill__arrow">
            <ArrowRightIcon />
          </span>
        </a>
      ) : (
        <a href={href} aria-label={`Open, ${title}`} data-scroll-id={scrollId}>
          <span className="round">
            <ArrowRightIcon />
          </span>
        </a>
      )}
    </div>
  );
}
