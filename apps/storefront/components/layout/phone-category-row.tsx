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
  // biome-ignore lint/correctness/useExhaustiveDependencies: the marked area moves when the active one changes.
  useLayoutEffect(() => {
    const here = row.current?.querySelector<HTMLElement>('[aria-current]');
    if (!row.current || !here) return;
    row.current.scrollLeft = here.offsetLeft - (row.current.clientWidth - here.offsetWidth) / 2;
  }, [active]);
  return (
    <nav className="area-row" aria-label="Areas of the shop">
      <ul role="list" ref={row}>
        {items.map(({ label, href }) => (
          <li key={label}>
            <a href={href} aria-current={label === active ? 'page' : undefined}>
              {label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
