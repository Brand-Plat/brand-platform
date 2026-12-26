'use client';

import { useId, useState } from 'react';
import ChevronDownIcon from '@/components/icons/chevron-down-icon';
import { Icon } from '@/components/icons/icon';
import CardHeart from '@/components/ui/card-heart';
import Flags from '@/components/ui/flags';
import Price from '@/components/ui/price';
import type { MatchingItem, MatchingSet } from './types';

const PREVIEW = 3;

function MatchingCard({ item }: { item: MatchingItem }) {
  return (
    <article className="matching-card">
      {/* biome-ignore lint/a11y/useAnchorContent: a second way for a pointer only; the link beside it has the same address and the words. */}
      <a className="matching-card__picture" href={item.href} tabIndex={-1} aria-hidden="true" data-card-type="media">
        <img draggable={false} alt="" src={item.image.src} loading="lazy" />
      </a>
      <a className="matching-card__words" href={item.href}>
        <h3>
          <strong>{item.brand}</strong> <span>{item.name}</span>
        </h3>
        <Price parts={item.price} />
        <Flags flags={item.flags} />
        {item.note && (
          <p className="product-card__note">
            <Icon name="delivery" /> {item.note}
          </p>
        )}
      </a>
      <CardHeart className="matching-card__heart" />
    </article>
  );
}

/** "Matching items": the products that go with this one. */
export default function MatchingItems({ set }: { set: MatchingSet }) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const long = set.items.length >= PREVIEW;
  const items = long && !open ? set.items.slice(0, PREVIEW) : set.items;
  return (
    <section>
      <div className="matching__head">
        {set.image && <img draggable={false} alt="" src={set.image} loading="lazy" />}
        <h2>
          {set.title} <span>{set.subtitle}</span>
        </h2>
      </div>
      <div className="matching" data-short={(long && !open) || undefined}>
        <ul id={listId} className="matching__list" role="list">
          {items.map((item) => (
            <li key={item.href}>
              <MatchingCard item={item} />
            </li>
          ))}
        </ul>
        {long && (
          <button
            type="button"
            className="matching__more"
            aria-expanded={open}
            aria-controls={listId}
            onClick={() => setOpen(!open)}
          >
            {open ? 'View less' : 'View all'}
            <ChevronDownIcon up={open} />
          </button>
        )}
      </div>
    </section>
  );
}
