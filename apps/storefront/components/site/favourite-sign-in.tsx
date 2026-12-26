'use client';

import { useEffect } from 'react';
import { OPEN_SELECT_BOARD } from '@/lib/client/account-dialog-events';
import { FAVOURITES_CHANGED, isFavourite, toggleFavourite } from '@/lib/client/favourites';
import { loginUrl } from '@/lib/client/login';
import { signedInHere } from '@/lib/client/session';
import { showToast } from '@/lib/client/toast';

const HEARTS = 'button[data-favourite], button[aria-label*="to favourites"], button[data-saved]';
const SAVED_NAME = 'Remove from favourites';
const LEAVE_AFTER_MS = 250;

function itemOf(heart: Element) {
  const link = heart.closest('article, li, [data-card-type]')?.querySelector<HTMLAnchorElement>('a[href]');
  return new URL(link?.href ?? location.href).pathname;
}

function show(heart: HTMLElement, saved: boolean) {
  if (saved === heart.hasAttribute('data-saved')) return;
  if (saved) {
    heart.dataset.emptyName = heart.getAttribute('aria-label') ?? 'Add to favourites';
    heart.dataset.saved = '';
    heart.setAttribute('aria-label', SAVED_NAME);
  } else {
    delete heart.dataset.saved;
    heart.setAttribute('aria-label', heart.dataset.emptyName ?? 'Add to favourites');
  }
}

function showAll() {
  for (const heart of document.querySelectorAll<HTMLElement>(HEARTS)) show(heart, isFavourite(itemOf(heart)));
}

export default function FavouriteSignIn() {
  useEffect(() => {
    let hideNotice: (() => void) | undefined;
    const onClick = (e: MouseEvent) => {
      const heart = e.target instanceof Element ? e.target.closest<HTMLElement>(HEARTS) : null;
      if (!heart) return;
      e.preventDefault();
      e.stopPropagation();
      if (!signedInHere()) {
        heart.dataset.leaving = '';
        window.setTimeout(() => window.location.assign(loginUrl()), LEAVE_AFTER_MS);
        return;
      }
      const item = itemOf(heart);
      const saved = toggleFavourite(item);
      show(heart, saved);
      hideNotice?.();
      if (!saved) return;
      const detail = { item, returnTo: heart };
      hideNotice = showToast(
        'Saved to your favourites',
        {
          label: 'Add to a board',
          onClick: () => window.dispatchEvent(new CustomEvent(OPEN_SELECT_BOARD, { detail })),
        },
        true,
      );
    };
    const onReturn = () => {
      for (const heart of document.querySelectorAll('[data-leaving]')) heart.removeAttribute('data-leaving');
    };
    if (signedInHere()) showAll();
    document.addEventListener('click', onClick, true);
    window.addEventListener('pageshow', onReturn);
    window.addEventListener(FAVOURITES_CHANGED, showAll);
    return () => {
      hideNotice?.();
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('pageshow', onReturn);
      window.removeEventListener(FAVOURITES_CHANGED, showAll);
    };
  }, []);
  return null;
}
