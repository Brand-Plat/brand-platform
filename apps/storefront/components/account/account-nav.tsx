'use client';

import { useEffect, useRef } from 'react';
import { Icon, type IconName } from '@/components/icons/icon';
import nav from '@/content/account/pages.json';

const same = (a: string, b: string) => a.replace(/\/$/, '') === b.replace(/\/$/, '');

export default function AccountNav({ path }: { path: string }) {
  const list = useRef<HTMLElement>(null);
  const current = nav.nav.flatMap(({ links }) => links).find(({ href }) => same(href, path))?.href;
  useEffect(() => {
    const strip = list.current;
    const here = current ? strip?.querySelector<HTMLElement>(`a[href="${CSS.escape(current)}"]`) : null;
    if (strip && here && strip.scrollWidth > strip.clientWidth)
      strip.scrollLeft = here.offsetLeft - strip.offsetLeft - 14;
    else if (strip && here) strip.scrollTop = here.offsetTop - strip.clientHeight / 2;
  }, [current]);
  return (
    <nav ref={list} className="account__nav" aria-label="Your account">
      {nav.nav.map(({ title, links }) => (
        <div key={title}>
          <p>{title}</p>
          <ul>
            {links.map(({ text, href, icon }) => (
              <li key={href}>
                <a href={href} aria-current={href === current ? 'page' : undefined}>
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
