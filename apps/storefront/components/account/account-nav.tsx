'use client';

import { useEffect, useRef } from 'react';
import { Icon, type IconName } from '@/components/icons/icon';
import nav from '@/content/account/pages.json';

const same = (a: string, b: string) => a.replace(/\/$/, '') === b.replace(/\/$/, '');

export default function AccountNav({ path }: { path: string }) {
  const list = useRef<HTMLElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the marked link moves when the path changes.
  useEffect(() => {
    const strip = list.current;
    const here = strip?.querySelector<HTMLElement>('[aria-current]');
    if (strip && here && strip.scrollWidth > strip.clientWidth)
      strip.scrollLeft = here.offsetLeft - strip.offsetLeft - 14;
    else if (strip && here) strip.scrollTop = here.offsetTop - strip.clientHeight / 2;
  }, [path]);
  return (
    <nav ref={list} className="account__nav" aria-label="Your account">
      {nav.nav.map(({ title, links }) => (
        <div key={title}>
          <p>{title}</p>
          <ul>
            {links.map(({ text, href, icon }) => (
              <li key={href}>
                <a href={href} aria-current={same(href, path) ? 'page' : undefined}>
                  <Icon name={icon as IconName} />
                  {text}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}
