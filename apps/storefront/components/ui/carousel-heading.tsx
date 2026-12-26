import ArrowRightIcon from '@/components/icons/arrow-right-icon';
import InfoIcon from '@/components/icons/info-icon';
import PillText from '@/components/ui/pill-text';
import { buttonText } from '@/lib/data/button-text';

export default function CarouselHeading({
  title,
  subtitle,
  cta,
  info = true,
  action,
}: {
  title: string;
  subtitle: string | null;
  cta?: { text: string; href: string } | null | undefined;
  info?: boolean;
  action?: React.ReactNode;
}) {
  return (
    <div className="section-heading">
      <div className="section-heading__words">
        <h2 className="section-title">{title}</h2>
        {subtitle && <p className="section-heading__line">{subtitle}</p>}
      </div>
      <div className="section-heading__side">
        {info && (
          <button
            type="button"
            aria-label="How recommendations work"
            aria-haspopup="dialog"
            aria-expanded="false"
            className="section-heading__info"
          >
            <InfoIcon />
          </button>
        )}
        {cta && (
          <a className="pill pill--small" aria-label={`${cta.text.trim()}, ${title}`} href={cta.href}>
            <PillText>{buttonText(cta.text)}</PillText>
            <span className="pill__arrow">
              <ArrowRightIcon className="" />
            </span>
          </a>
        )}
        {action}
      </div>
    </div>
  );
}
