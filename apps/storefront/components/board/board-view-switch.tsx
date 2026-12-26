'use client';

import { useRouter } from 'next/navigation';
import { type KeyboardEvent, useTransition } from 'react';
import { Icon } from '@/components/icons/icon';

const VIEWS = [
  { name: 'Grid', icon: 'gallery', isList: false },
  { name: 'Gallery', icon: 'widget', isList: true },
] as const;

export default function BoardViewSwitch({ path, list }: { path: string; list: boolean }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const go = (toList: boolean) => {
    if (toList !== list)
      startTransition(() => router.push(`${path}?viewMode=${toList ? 'list' : 'grid'}`, { scroll: false }));
  };
  const choose = (group: HTMLElement, toList: boolean) => {
    if (toList === list) return;
    go(toList);
    group.querySelectorAll('button')[VIEWS.findIndex((view) => view.isList === toList)]?.focus();
  };
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const isOn = e.key === 'ArrowRight' || e.key === 'ArrowDown';
    const isBack = e.key === 'ArrowLeft' || e.key === 'ArrowUp';
    if (!isOn && !isBack) return;
    e.preventDefault();
    choose(e.currentTarget, isOn);
  };
  return (
    <div
      role="radiogroup"
      aria-label="Switch view mode"
      className={`view-switch${list ? ' is-list' : ''}`}
      onKeyDown={onKeyDown}
    >
      {VIEWS.map(({ name, icon, isList }) => {
        const on = isList === list;
        return (
          // biome-ignore lint/a11y/useSemanticElements: a native radio can't hold the icon and words this one is drawn with.
          <button
            key={name}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            onClick={() => go(isList)}
          >
            <Icon name={icon} size="s" />
            {name}
          </button>
        );
      })}
    </div>
  );
}
