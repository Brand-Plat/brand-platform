import type { CollectionCard as Card } from '@/components/home/types';
import ArrowRightIcon from '@/components/icons/arrow-right-icon';
import PillText from '@/components/ui/pill-text';

export default function CollectionCard({
  card,
  landscape = false,
}: {
  card: Pick<Card, 'title' | 'subtitle' | 'href' | 'image'>;
  landscape?: boolean;
}) {
  return (
    <a className={`photo-card${landscape ? ' photo-card--wide' : ''}`} href={card.href} data-card-type="media">
      <span className="photo-card__photo bitten">
        <img draggable="false" alt={card.image.alt} loading="lazy" src={card.image.src} />
        <span className="bite" aria-hidden="true">
          <span className="pill pill--small">
            <PillText>Shop now</PillText>
            <span className="pill__arrow">
              <ArrowRightIcon />
            </span>
          </span>
        </span>
      </span>
      <span className="photo-card__title">{card.title}</span>
      {card.subtitle && <span className="photo-card__line">{card.subtitle}</span>}
    </a>
  );
}
