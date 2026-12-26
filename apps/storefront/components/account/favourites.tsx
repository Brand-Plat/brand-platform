'use client';

import { useEffect, useState } from 'react';
import type { ProductCard } from '@/app/api/product-cards/route';
import { favouritesBoardHref } from '@/components/board/favourites-board-sync';
import ArrowRightIcon from '@/components/icons/arrow-right-icon';
import { Icon } from '@/components/icons/icon';
import CarouselHeading from '@/components/ui/carousel-heading';
import PillText from '@/components/ui/pill-text';
import ScrollCarousel from '@/components/ui/scroll-carousel';
import { OPEN_SELECT_BOARD } from '@/lib/client/account-dialog-events';
import { FAVOURITES_CHANGED, favouriteItems, toggleFavourite } from '@/lib/client/favourites';
import { Go, Nothing } from './pieces';

function Favourite({ card }: { card: ProductCard }) {
  return (
    <article className="favourite" data-favourite={card.path}>
      <a className="favourite__picture bitten" href={card.path}>
        <img src={card.image} alt={card.alt} />
        {card.flag && <span className="favourite__flag">{card.flag}</span>}
      </a>
      <button
        type="button"
        className="favourite__remove"
        aria-label={`Remove item ${card.brand} ${card.name}`}
        data-favourite-remove={card.path}
        onClick={() => toggleFavourite(card.path)}
      >
        <Icon name="close" className="" />
      </button>
      <div className="bite favourite__board">
        <button
          type="button"
          className="round"
          aria-label={`Add to board ${card.brand} ${card.name}`}
          onClick={(event) =>
            window.dispatchEvent(
              new CustomEvent(OPEN_SELECT_BOARD, { detail: { item: card.path, returnTo: event.currentTarget } }),
            )
          }
        >
          <Icon name="plus" className="" />
        </button>
      </div>
      <a className="favourite__words" href={card.path}>
        <strong>{card.brand}</strong>
        <span>{card.name}</span>
        <span>{card.price}</span>
      </a>
    </article>
  );
}

/** The wish list's top: the products hearted in this browser, newest first, or how to start. */
export default function Favourites() {
  const [cards, setCards] = useState<ProductCard[] | null>(null);
  useEffect(() => {
    let abort: AbortController | null = null;
    const load = () => {
      abort?.abort();
      const paths = favouriteItems().filter((p) => /^\/[a-z0-9_-]+\.html$/.test(p));
      if (!paths.length) return setCards([]);
      abort = new AbortController();
      fetch(`/api/product-cards?${paths.map((p) => `p=${encodeURIComponent(p)}`).join('&')}`, { signal: abort.signal })
        .then((r) => (r.ok ? r.json() : []))
        .then(setCards)
        .catch(() => {});
    };
    load();
    window.addEventListener(FAVOURITES_CHANGED, load);
    return () => {
      abort?.abort();
      window.removeEventListener(FAVOURITES_CHANGED, load);
    };
  }, []);
  if (!cards) return <div className="account__reading" />;
  if (!cards.length)
    return (
      <div className="wish-list__none">
        <Nothing
          heading="h1"
          first="Save your"
          second="favourites"
          action={
            <Go href="/women-home" className="pill--key">
              Find yours
            </Go>
          }
        >
          Tap the heart to gather everything you love, right here.
        </Nothing>
      </div>
    );
  return (
    <section data-favourites-section="">
      <CarouselHeading
        title="Favourites"
        subtitle={cards.length === 1 ? 'One thing you love' : `${cards.length} things you love`}
        info={false}
        action={
          <a
            className="pill pill--small"
            href={favouritesBoardHref(cards.map((c) => c.path))}
            data-testid="favorites-carousel-see-more"
          >
            <PillText>See more</PillText>
            <span className="pill__arrow">
              <ArrowRightIcon className="" />
            </span>
          </a>
        }
      />
      <ScrollCarousel
        label="your favourites"
        items={cards.map((card) => ({ key: card.path, node: <Favourite card={card} /> }))}
      />
    </section>
  );
}
