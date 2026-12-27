'use client';

import { type ReactNode, useEffect, useRef } from 'react';
import { useSiteCopy } from '@/components/site/site-copy';
import { signedInHere } from '@/lib/client/session';
import { showToast } from '@/lib/client/toast';

export default function KidsInterestsSignIn({ anchor, children }: { anchor: string; children: ReactNode }) {
  const site = useSiteCopy();
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    if (window.location.hash === `#${anchor}`) element.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const save = element.querySelector<HTMLButtonElement>('[data-save]');
    const boxes = () => [...element.querySelectorAll<HTMLInputElement>('input[type=checkbox]')];
    const key = `interests:${window.location.pathname}`;
    if (signedInHere()) {
      try {
        const kept: string[] = JSON.parse(localStorage.getItem(key) ?? '[]');
        for (const box of boxes()) box.checked = kept.includes(box.value);
      } catch {}
      const keep = () => {
        try {
          localStorage.setItem(key, JSON.stringify(boxes().flatMap((box) => (box.checked ? [box.value] : []))));
        } catch {}
        showToast('Your choices are saved', undefined, true);
      };
      save?.addEventListener('click', keep);
      return () => save?.removeEventListener('click', keep);
    }
    let sent = false;
    const signIn = () => {
      if (sent) return;
      sent = true;
      window.history.pushState({}, '', `#${anchor}`);
      const target = encodeURIComponent(window.location.pathname + window.location.search + window.location.hash);
      window.location.href = `${site.accountMenu.loginUrl}?target=${target}`;
    };
    const onChange = (event: Event) => {
      if (!(event.target instanceof HTMLInputElement) || event.target.type !== 'checkbox') return;
      signIn();
    };
    element.addEventListener('change', onChange);
    save?.addEventListener('click', signIn);
    return () => {
      element.removeEventListener('change', onChange);
      save?.removeEventListener('click', signIn);
    };
  }, [anchor, site.accountMenu.loginUrl]);
  return (
    <div id={anchor} ref={root}>
      {children}
    </div>
  );
}
