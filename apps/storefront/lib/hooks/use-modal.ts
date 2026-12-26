'use client';

import { type RefObject, useEffect, useRef } from 'react';

const STOPS =
  'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';
const stack: HTMLElement[] = [];
let release: (() => void) | null = null;

function holdPage() {
  const { documentElement: html, body } = document;
  const before = { overflow: html.style.overflow, padding: body.style.paddingRight };
  const scrollbar = window.innerWidth - html.clientWidth;
  html.style.overflow = 'hidden';
  if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`;
  release = () => {
    html.style.overflow = before.overflow;
    body.style.paddingRight = before.padding;
    release = null;
  };
}

function keepInside(panel: HTMLElement, e: KeyboardEvent) {
  const stops = [...panel.querySelectorAll<HTMLElement>(STOPS)].filter((el) => el.getClientRects().length > 0);
  const first = stops[0];
  const last = stops.at(-1);
  const at = document.activeElement;
  if (!first || !last) e.preventDefault();
  else if (e.shiftKey && (at === first || at === panel)) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && at === last) {
    e.preventDefault();
    first.focus();
  }
}

/** `active`: from when the panel is on the page until it starts to close. `returnTo`: where focus goes back to, when not to what had it. */
export function useModal(
  panel: RefObject<HTMLElement | null>,
  active: boolean,
  onClose: () => void,
  returnTo?: RefObject<HTMLElement | null>,
) {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const el = panel.current;
    if (!active || !el) return;
    const opener = returnTo?.current ?? (document.activeElement as HTMLElement | null);
    if (!stack.length) holdPage();
    stack.push(el);
    if (!el.contains(document.activeElement)) el.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (stack.at(-1) !== el) return;
      if (e.key === 'Escape') close.current();
      else if (e.key === 'Tab') keepInside(el, e);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      stack.splice(stack.indexOf(el), 1);
      if (!stack.length) release?.();
      opener?.focus({ preventScroll: true });
    };
  }, [active, panel, returnTo]);
}
