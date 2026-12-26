'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '@/components/icons/icon';
import PillText from '@/components/ui/pill-text';
import RoundButton from '@/components/ui/round-button';
import SiteDialog from '@/components/ui/site-dialog';
import { FOLLOWS_CHANGED, following, toggleFollow } from '@/lib/client/follows';
import { useBrowserValue } from '@/lib/hooks/use-browser-value';
import { focusFirst } from '@/lib/utils/focus-first';

function Found({ name, typed }: { name: string; typed: string }) {
  const at = name.toLowerCase().indexOf(typed.toLowerCase());
  const end = at + typed.length;
  return (
    <>
      <strong>{name.slice(0, at)}</strong>
      {name.slice(at, end)}
      <strong>{name.slice(end)}</strong>
    </>
  );
}

function BrandList({ brands }: { brands: string[] }) {
  const [text, setText] = useState('');
  const [followed] = useBrowserValue(following, FOLLOWS_CHANGED);
  const field = useRef<HTMLInputElement>(null);
  const typed = text.trim();
  useEffect(() => focusFirst(field.current), []);

  const groups = useMemo(() => {
    if (typed) {
      const names = brands.filter((name) => name.toLowerCase().includes(typed.toLowerCase()));
      return names.length ? [{ letter: '', names }] : [];
    }
    const letters = new Map<string, string[]>();
    for (const name of brands) {
      const letter = name.charAt(0).toUpperCase();
      letters.set(letter, [...(letters.get(letter) ?? []), name]);
    }
    return [...letters].map(([letter, names]) => ({ letter, names }));
  }, [brands, typed]);

  return (
    <div className="brand-picker">
      <h2 className="dialog-title">Add brands</h2>
      <div className="search-field">
        <Icon name="search" size="m" />
        <input
          ref={field}
          type="text"
          value={text}
          placeholder="Type in brand name"
          aria-label="Brand name"
          data-testid="search-input"
          onChange={(event) => setText(event.target.value)}
        />
        {text && (
          <RoundButton
            icon="close"
            label="Clear"
            onClick={() => {
              setText('');
              field.current?.focus();
            }}
          />
        )}
      </div>
      {!typed && <h3 className="brand-picker__all">All brands</h3>}
      <div key={typed} className="brand-picker__list">
        {groups.map(({ letter, names }) => (
          <section key={letter}>
            {letter && <h4 className="list-bar">{letter}</h4>}
            <ul role="list">
              {names.map((name) => {
                const on = followed?.includes(name) ?? false;
                return (
                  <li key={name}>
                    <span>{typed ? <Found name={name} typed={typed} /> : name}</span>
                    <button
                      type="button"
                      className="follow-chip"
                      aria-label={`${on ? 'Unfollow' : 'Follow'} ${name}`}
                      aria-pressed={on}
                      onClick={() => toggleFollow(name, 'brand')}
                    >
                      <Icon name={on ? 'tick' : 'plus'} />
                      {on ? 'Following' : 'Follow'}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        {!groups.length && (
          <p role="status">
            <strong>Hmm, no matches.</strong>
            <br />
            Try a different search term or check the spelling.
          </p>
        )}
      </div>
    </div>
  );
}

/** The button that opens every brand's name with a Follow button beside it. */
export default function AddBrands({ brands }: { brands: string[] }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        ref={button}
        type="button"
        className="pill"
        aria-label="Add brands"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <PillText>Add brands</PillText>
        <span className="pill__arrow">
          <Icon name="plus" />
        </span>
      </button>
      <SiteDialog open={open} onClose={() => setOpen(false)} size="wide" label="Add brands" returnFocus={button} raw>
        <BrandList brands={brands} />
      </SiteDialog>
    </>
  );
}
