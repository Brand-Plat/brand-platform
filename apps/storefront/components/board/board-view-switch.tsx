'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { Icon } from '@/components/icons/icon';

const ICONS = { Grid: 'gallery', Gallery: 'widget' } as const;

export default function BoardViewSwitch({ path, list }: { path: string; list: boolean }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const go = (toList: boolean) => {
    if (toList !== list)
      startTransition(() => router.push(`${path}?viewMode=${toList ? 'list' : 'grid'}`, { scroll: false }));
  };
  return (
    <div
      role="radiogroup"
      aria-label="Switch view mode"
      className={`view-switch${list ? ' is-list' : ''}`}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') go(true);
        if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') go(false);
      }}
    >
      {(['Grid', 'Gallery'] as const).map((name) => {
        const on = (name === 'Gallery') === list;
        return (
          <button
            key={name}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            onClick={() => go(name === 'Gallery')}
          >
            <Icon name={ICONS[name]} size="s" />
            {name}
          </button>
        );
      })}
    </div>
  );
}
