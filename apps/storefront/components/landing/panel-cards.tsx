import type { CollectionCard } from '@/components/home/types';
import ArrowRightIcon from '@/components/icons/arrow-right-icon';
import CarouselHeading from '@/components/ui/carousel-heading';
import PillText from '@/components/ui/pill-text';
import ScrollCarousel from '@/components/ui/scroll-carousel';

export default function PanelCards({
  title,
  subtitle,
  cards,
}: {
  title: string;
  subtitle: string | null;
  cards: CollectionCard[];
}) {
  return (
    <>
      <CarouselHeading title={title} subtitle={subtitle} info={false} />
      <ScrollCarousel
        label="a carousel of items"
        items={cards.map((card, i) => ({
          key: `${i}-${card.href}`,
          node: (
            <a className="panel-card bitten" href={card.href}>
              <span className="panel-card__name">{card.title}</span>
              {card.subtitle && <span className="panel-card__line">{card.subtitle}</span>}
              <span className="panel-card__photo">
                <img src={card.image.src} alt={card.image.alt} loading="lazy" draggable={false} />
              </span>
              <span className="bite" aria-hidden="true">
                <span className="pill pill--small">
                  <PillText>Shop now</PillText>
                  <span className="pill__arrow">
                    <ArrowRightIcon />
                  </span>
                </span>
              </span>
            </a>
          ),
        }))}
      />
    </>
  );
}
