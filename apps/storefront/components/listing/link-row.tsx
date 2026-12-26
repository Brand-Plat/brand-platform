'use client';

import { type ReactNode, useEffect, useRef, useState } from 'react';
import ChevronLeftIcon from '@/components/icons/chevron-left-icon';
import ChevronRightIcon from '@/components/icons/chevron-right-icon';

export default function LinkRow({ label, children }: { label: string; children: ReactNode }) {
  const row = useRef<HTMLUListElement>(null);
  const [more, setMore] = useState({ before: false, after: false });

  useEffect(() => {
    const ul = row.current;
    if (!ul) return;
    const look = () =>
      setMore({ before: ul.scrollLeft > 4, after: ul.scrollLeft + ul.clientWidth < ul.scrollWidth - 4 });
    look();
    const size = new ResizeObserver(look);
    size.observe(ul);
    ul.addEventListener('scroll', look, { passive: true });
    return () => {
      size.disconnect();
      ul.removeEventListener('scroll', look);
    };
  }, []);

  const move = (by: 1 | -1) =>
    row.current?.scrollBy({
      left: by * row.current.clientWidth * 0.7,
      behavior: 'smooth',
    });
  return (
    <nav
      className="link-row"
      aria-label={label}
      data-before={more.before || undefined}
      data-after={more.after || undefined}
    >
      <ul ref={row} role="list">
        {children}
      </ul>
      {more.before && (
        <button
          className="link-row__arrow link-row__arrow--before"
          type="button"
          aria-label={`Previous ${label.toLowerCase()}`}
          onClick={() => move(-1)}
        >
          <ChevronLeftIcon />
        </button>
      )}
      {more.after && (
        <button
          className="link-row__arrow"
          type="button"
          aria-label={`More ${label.toLowerCase()}`}
          onClick={() => move(1)}
        >
          <ChevronRightIcon />
        </button>
      )}
    </nav>
  );
}
