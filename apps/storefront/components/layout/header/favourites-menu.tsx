'use client';

import { useEffect, useState } from 'react';
import type { ProductCard } from '@/app/api/product-cards/route';
import { Go } from '@/components/account/pieces';
import { Icon } from '@/components/icons/icon';
import { useSiteCopy } from '@/components/site/site-copy';
import { FAVOURITES_CHANGED, favouriteItems } from '@/lib/client/favourites';
import { loginUrl } from '@/lib/client/login';
import { signedInHere } from '@/lib/client/session';
import { useBrowserValue } from '@/lib/hooks/use-browser-value';
import HeaderPop, { useHeaderPop } from './header-pop';
import IconCount, { withCount } from './icon-count';
import PopEmpty from './pop-empty';

const SHOWN = 3;

const products = (items: string[]) => items.filter((item) => /^\/[a-z0-9_-]+\.html$/.test(item));

function useProductCards(open: boolean, newest: string) {
  const [cards, setCards] = useState<ProductCard[]>([]);

  useEffect(() => {
    if (!open) return;
    if (!newest) return setCards([]);
    const abort = new AbortController();
    const query = newest.split(' ').map((path) => `p=${encodeURIComponent(path)}`);
    fetch(`/api/product-cards?${query.join('&')}`, { signal: abort.signal })
      .then((answer) => (answer.ok ? answer.json() : []))
      .then(setCards)
      .catch(() => {});
    return () => abort.abort();
  }, [open, newest]);

  return cards;
}

/** The header's heart: the way to the favourites, with the newest of them in a panel under it and, once signed in, how many there are. */
export default function FavouritesMenu() {
  const copy = useSiteCopy().favouritesMenu;
  const pop = useHeaderPop();
  const [saved] = useBrowserValue(
    () => ({ signedIn: signedInHere(), items: signedInHere() ? favouriteItems() : [] }),
    FAVOURITES_CHANGED,
    'storage',
  );
  const count = saved?.items.length ?? 0;
  const newest = products(saved?.items ?? [])
    .slice(0, SHOWN)
    .join(' ');
  const cards = useProductCards(pop.open, newest);

  return (
    <HeaderPop
      pop={pop}
      id="favourites-panel"
      href={copy.href}
      label={withCount('Wish list', count)}
      title={copy.title}
      icon={
        <>
          <Icon name="heart" size="m" />
          <IconCount count={count} testId="wishlist-badge" />
        </>
      }
      width={newest ? 380 : 340}
      testId="wardrobe"
      className="favourites-pop"
    >
      {!newest ? (
        <PopEmpty icon="heart" lines={copy.empty} text={saved?.signedIn ? copy.emptyText : copy.signedOutText}>
          {saved?.signedIn ? (
            <Go href="/women-home">{copy.cta}</Go>
          ) : (
            <Go onClick={() => window.location.assign(loginUrl())}>{copy.signIn}</Go>
          )}
        </PopEmpty>
      ) : (
        <>
          <h2 className="pop-title">{copy.title}</h2>
          <ul role="list" className="favourites-pop__items">
            {newest.split(' ').map((path) => {
              const card = cards.find((c) => c.path === path);
              return (
                <li key={path}>
                  {card && (
                    <a href={path}>
                      <img src={card.image} alt="" />
                      <strong>{card.brand}</strong>
                      <span className="brand-sr-only">{card.name}</span>
                      <span>{card.price}</span>
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
          <Go href={copy.href}>{copy.all}</Go>
        </>
      )}
    </HeaderPop>
  );
}
