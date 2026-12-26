'use client';

import { useEffect, useState } from 'react';
import FollowPill from '@/components/ui/follow-pill';
import { FOLLOWS_CHANGED, following } from '@/lib/client/follows';
import { useBrowserValue } from '@/lib/hooks/use-browser-value';

export type Followable = { name: string; href: string; image: string | null };

function Cards({ list, kind }: { list: Followable[]; kind: 'creator' | 'brand' }) {
  return (
    <ul className={`people people--${kind}`} role="list">
      {list.map(({ name, href, image }) => (
        <li key={name}>
          <a href={href}>
            <span className="people__picture">
              {image ? <img src={image} alt="" loading="lazy" /> : <span>{name}</span>}
            </span>
            <strong>{name}</strong>
          </a>
          <FollowPill name={name} kind={kind} className="pill--small" />
        </li>
      ))}
    </ul>
  );
}

/** Who you follow, kept in this browser, then suggestions. `others`: the names of the other kind, which share the list. */
export default function Following({
  kind,
  known,
  others,
  nothing,
}: {
  kind: 'creator' | 'brand';
  known: Followable[];
  others: string[];
  nothing: React.ReactNode;
}) {
  const [names] = useBrowserValue(following, FOLLOWS_CHANGED);
  const mine = (names ?? [])
    .filter((n) => !others.includes(n))
    .map(
      (n) =>
        known.find((k) => k.name === n) ?? {
          name: n,
          href: kind === 'brand' ? `/catalogue/?q=${encodeURIComponent(n)}` : '/get-the-look-women/',
          image: null,
        },
    );
  const [skip, setSkip] = useState<string[]>([]);
  useEffect(() => setSkip(following()), []);
  return (
    <>
      {names && (mine.length ? <Cards list={mine} kind={kind} /> : nothing)}
      <section className="account__section">
        <h2 className="section-title">{kind === 'brand' ? 'Brands you might like' : 'Creators you might like'}</h2>
        <p className="section-heading__line">Follow them to see more from them first</p>
        <Cards list={known.filter((k) => k.image && !skip.includes(k.name)).slice(0, 12)} kind={kind} />
      </section>
    </>
  );
}
