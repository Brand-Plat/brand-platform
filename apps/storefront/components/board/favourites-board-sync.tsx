'use client';

import { useEffect } from 'react';
import { FAVOURITES_CHANGED, favouriteItems } from '@/lib/client/favourites';
import { loginUrl } from '@/lib/client/login';
import { signedInHere } from '@/lib/client/session';

export const favouritesBoardHref = (paths: string[], keep?: URLSearchParams) => {
  const q = new URLSearchParams();
  for (const [k, v] of keep ?? []) if (k !== 'p') q.append(k, v);
  for (const p of paths) q.append('p', p);
  const s = q.toString();
  return `/boards/favorites/${s ? `?${s}` : ''}`;
};

const products = () => favouriteItems().filter((p) => /^\/[a-z0-9_-]+\.html$/.test(p));

export default function FavouritesBoardSync() {
  useEffect(() => {
    if (!signedInHere()) {
      window.location.replace(loginUrl());
      return;
    }
    const sync = () => {
      const here = new URLSearchParams(location.search);
      const wanted = products();
      if (here.getAll('p').join('|') !== wanted.join('|')) window.location.replace(favouritesBoardHref(wanted, here));
    };
    sync();
    window.addEventListener(FAVOURITES_CHANGED, sync);
    return () => window.removeEventListener(FAVOURITES_CHANGED, sync);
  }, []);
  return null;
}
