'use client';

import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { Icon } from '@/components/icons/icon';
import SearchIcon from '@/components/icons/search-icon';
import TickIcon from '@/components/icons/tick-icon';
import { following, onFollowsChange, toggleFollow } from '@/lib/client/follows';
import { loginUrl } from '@/lib/client/login';
import { signedInHere } from '@/lib/client/session';
import type { BrandLink } from '@/lib/data/info-types';
import { keyed } from '@/lib/utils/keyed';

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
const idOf = (letter: string) => `section-${letter}`;

function useFollowed() {
  const [followed, setFollowed] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    if (!signedInHere()) return;
    const read = () => setFollowed(new Set(following()));
    read();
    return onFollowsChange(read);
  }, []);
  return followed;
}

const follow = (name: string) => {
  if (signedInHere()) toggleFollow(name, 'brand');
  else window.location.href = loginUrl();
};

function LetterSection({
  letter,
  brands,
  followed,
}: {
  letter: string;
  brands: BrandLink[];
  followed: ReadonlySet<string>;
}) {
  return (
    <section className="brand-index__letter" id={idOf(letter)}>
      <h2>{letter}</h2>
      <ul role="list">
        {keyed(brands, (brand) => brand.name).map(({ key, item: brand }) => {
          const on = followed.has(brand.name);
          return (
            <li key={key}>
              <a href={brand.href}>{brand.name}</a>
              <button
                type="button"
                aria-label={`${on ? 'Unfollow' : 'Follow'} ${brand.name}`}
                aria-pressed={on}
                onClick={() => follow(brand.name)}
              >
                {on ? <TickIcon /> : <Icon name="plus" className="" />}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Every brand under its first letter: a search, the letters to jump to, and a Follow beside each name. */
export default function BrandIndex({ sections }: { sections: { letter: string; brands: BrandLink[] }[] }) {
  const [words, setWords] = useState('');
  const query = plain(useDeferredValue(words).trim());
  const followed = useFollowed();
  const shown = useMemo(
    () =>
      query
        ? sections
            .map((s) => ({ ...s, brands: s.brands.filter((b) => plain(b.name).includes(query)) }))
            .filter((s) => s.brands.length)
        : sections,
    [query, sections],
  );
  if (!sections.length)
    return (
      <div className="brand-index">
        <p className="brand-index__none">No brands here yet. All Brands has everything we sell today.</p>
      </div>
    );
  return (
    <div className="brand-index">
      <div className="brand-index__tools">
        <div className="brand-index__search">
          <SearchIcon />
          <input
            id="all-brands-search"
            type="text"
            autoComplete="off"
            placeholder="Search brands"
            aria-label="Search brands"
            value={words}
            onChange={(e) => setWords(e.target.value)}
          />
          {words && (
            <button type="button" aria-label="Clear search" onClick={() => setWords('')}>
              <Icon name="close" className="" />
            </button>
          )}
        </div>
        <ol className="brand-index__letters" role="list">
          {sections.map(({ letter }) => (
            <li key={letter}>
              {shown.some((s) => s.letter === letter) ? (
                <a href={`#${idOf(letter)}`}>{letter}</a>
              ) : (
                <span>{letter}</span>
              )}
            </li>
          ))}
        </ol>
      </div>
      <p className="brand-index__none" role="status">
        {query && !shown.length ? 'Hmm, no matches. Try a different search term or check the spelling.' : ''}
      </p>
      {shown.map(({ letter, brands }) => (
        <LetterSection key={letter} letter={letter} brands={brands} followed={followed} />
      ))}
    </div>
  );
}
