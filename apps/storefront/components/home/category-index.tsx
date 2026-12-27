'use client';

import { useState } from 'react';
import ArrowRightIcon from '@/components/icons/arrow-right-icon';

type Entry = { name: string; detail: string | null; href: string; image: { src: string; alt: string } };

export default function CategoryIndex({ entries }: { entries: Entry[] }) {
  const [shown, setShown] = useState(0);
  return (
    <div className="category-index">
      {/* biome-ignore lint/a11y/useAnchorContent: a repeat for the mouse; the list beside it has the same link by name. */}
      <a className="category-index__photo bitten" href={entries[shown]!.href} tabIndex={-1} aria-hidden="true">
        {entries.map(({ href, image }, i) => (
          <img key={href} src={image.src} alt="" draggable={false} className={i === shown ? 'is-shown' : undefined} />
        ))}
        <span className="bite">
          <span className="round">
            <ArrowRightIcon />
          </span>
        </span>
      </a>
      <ul role="list">
        {entries.map(({ name, detail, href, image }, i) => (
          <li key={href}>
            <a
              href={href}
              className={i === shown ? 'is-shown' : undefined}
              onPointerEnter={(event) => event.pointerType === 'mouse' && setShown(i)}
              onFocus={() => setShown(i)}
            >
              <img src={image.src} alt="" loading="lazy" draggable={false} />
              <span className="category-index__name">{name}</span>
              {detail && <span className="category-index__detail">{detail}</span>}
              <ArrowRightIcon />
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
