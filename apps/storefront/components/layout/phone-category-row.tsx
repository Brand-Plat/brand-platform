'use client';

import { useLayoutEffect, useRef } from 'react';

/** Phones: the shop's areas (Fashion, Sports, Designer…) in a row under the header. It starts with the current one in the middle, or as near as the row goes. */
export default function PhoneCategoryRow({
  items,
  active,
}: {
  items: { label: string; href: string }[];
  active: string;
}) {
  const row = useRef<HTMLUListElement>(null);
  const place = items.findIndex(({ label }) => label === active);
  useLayoutEffect(() => {
    const here = row.current?.children[place]?.querySelector('a');
    if (!row.current || !here) return;
    row.current.scrollLeft = here.offsetLeft - (row.current.clientWidth - here.offsetWidth) / 2;
  }, [place]);
  return (
    <nav className="area-row" aria-label="Areas of the shop">
      <ul role="list" ref={row}>
        {items.map(({ label, href }, i) => (
          <li key={label}>
            <a href={href} aria-current={i === place ? 'page' : undefined}>
              {label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
