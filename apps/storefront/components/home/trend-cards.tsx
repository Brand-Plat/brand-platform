'use client';

import { useState } from 'react';
import ArrowRightIcon from '@/components/icons/arrow-right-icon';
import ScrollCarousel from '@/components/ui/scroll-carousel';
import type { CollectionCard } from './types';

export default function TrendCards({ cards }: { cards: CollectionCard[] }) {
  const [open, setOpen] = useState(0);
  return (
    <div className="trends">
      <ScrollCarousel
        label="a carousel of items"
        itemClassName="trends__item"
        listClassName="trends__list"
        items={cards.map((card, i) => ({
          key: `${i}-${card.href}`,
          className: i === open ? 'is-open' : undefined,
          node: (
            <a
              href={card.href}
              data-entity-id={card.entityId}
              className="trend"
              onPointerEnter={(event) => event.pointerType === 'mouse' && setOpen(i)}
              onFocus={() => setOpen(i)}
            >
              <span className="trend__photo bitten" data-card-type="media">
                <img src={card.image.src} alt="" loading="lazy" draggable={false} />
                <span className="bite" aria-hidden="true">
                  <span className="round">
                    <ArrowRightIcon />
                  </span>
                </span>
              </span>
              <span className="trend__name">{card.title}</span>
              <span className="trend__line">{card.subtitle}</span>
            </a>
          ),
        }))}
      />
    </div>
  );
}
