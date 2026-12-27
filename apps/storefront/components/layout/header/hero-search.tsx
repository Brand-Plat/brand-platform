'use client';

import { type FormEvent, type KeyboardEvent, useEffect, useId, useRef, useState } from 'react';
import SearchIcon from '@/components/icons/search-icon';
import type { Shop } from '@/lib/utils/shop';

function Highlighted({ term, typed }: { term: string; typed: string }) {
  const q = typed.toLowerCase().trim();
  let at = term.startsWith(q) ? 0 : term.indexOf(' ' + q);
  if (at > 0) at += 1;
  if (!q || at < 0) return <b>{term}</b>;
  return (
    <>
      <b>{term.slice(0, at)}</b>
      {term.slice(at, at + q.length)}
      <b>{term.slice(at + q.length)}</b>
    </>
  );
}

function useSearchWords(shop: Shop) {
  const [value, setValue] = useState('');
  const [typed, setTyped] = useState('');
  const { suggestions, active, setActive } = useSuggestions(typed, shop);

  function type(words: string) {
    setValue(words);
    setTyped(words);
  }
  function move(step: 1 | -1) {
    const n = suggestions.length + 1;
    const next = ((active + 1 + step + n) % n) - 1;
    setActive(next);
    setValue(next < 0 ? typed : suggestions[next]!);
  }

  return { value, typed, suggestions, active, type, move };
}

function useSuggestions(typed: string, shop: Shop) {
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [active, setActive] = useState(-1);

  useEffect(() => {
    const q = typed.trim();
    if (!q) {
      setSuggestions([]);
      return;
    }
    const abort = new AbortController();
    const timer = window.setTimeout(() => {
      fetch(`/api/search-suggestions?shop=${encodeURIComponent(shop)}&q=${encodeURIComponent(q)}`, {
        signal: abort.signal,
      })
        .then((r) => (r.ok ? r.json() : []))
        .then((list: string[]) => {
          setSuggestions(list);
          setActive(-1);
        })
        .catch(() => {});
    }, 120);
    return () => {
      window.clearTimeout(timer);
      abort.abort();
    };
  }, [typed, shop]);

  return { suggestions, active, setActive };
}

function useOpenList() {
  const [open, setOpen] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !form.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);
  return { form, open, setOpen };
}

function Suggestions({
  listId,
  terms,
  typed,
  active,
  onChoose,
}: {
  listId: string;
  terms: string[];
  typed: string;
  active: number;
  onChoose: (term: string) => void;
}) {
  return (
    <div id={listId} role="listbox" aria-label="Suggested searches" className="hero-suggestions">
      {terms.map((term, i) => (
        <button
          type="button"
          tabIndex={-1}
          key={term}
          id={`${listId}-${i}`}
          role="option"
          aria-selected={i === active}
          onPointerDown={(event) => event.preventDefault()}
          onClick={() => onChoose(term)}
        >
          <Highlighted term={term} typed={typed} />
        </button>
      ))}
    </div>
  );
}

/**
 * The header's search: a glass pill that lists suggested searches while you type
 * (app/api/search-suggestions). The arrow keys move through them, Enter or a
 * click searches the shop's listing, and Escape or a press outside closes the
 * list. The header has one per layout (wide, phone);
 * `main` is the one with the id that "Skip to search" goes to.
 */
export default function HeroSearch({ action, shop, main = false }: { action: string; shop: Shop; main?: boolean }) {
  const { value, typed, suggestions, active, type, move } = useSearchWords(shop);
  const { form, open, setOpen } = useOpenList();
  const field = useRef<HTMLInputElement>(null);
  const ownId = useId();
  const listId = main ? 'header-search-dropdown' : ownId;

  function search(term: string) {
    const q = term.trim();
    if (q) window.location.assign(`${action}?q=${encodeURIComponent(q)}`);
    else field.current?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') setOpen(false);
    if (!suggestions.length || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
    event.preventDefault();
    move(event.key === 'ArrowDown' ? 1 : -1);
  }

  const listed = open && suggestions.length > 0;
  return (
    // biome-ignore lint/a11y/useSemanticElements: the form is itself an item of the header's flex row (hero-nav.css), and a <search> can't submit, so it would add a box around it.
    <form
      ref={form}
      className="header-search"
      role="search"
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        search(value);
      }}
    >
      <button type="submit" aria-label="Search">
        <SearchIcon />
      </button>
      <input
        ref={field}
        id={main ? 'header-search-input' : undefined}
        type="search"
        role="combobox"
        aria-expanded={listed}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={listed && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        value={value}
        onFocus={() => setOpen(true)}
        onBlur={(event) => {
          if (!form.current?.contains(event.relatedTarget)) setOpen(false);
        }}
        onChange={(event) => {
          type(event.target.value);
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
        placeholder="Search"
        aria-label="Search products"
      />
      {listed && <Suggestions listId={listId} terms={suggestions} typed={typed} active={active} onChoose={search} />}
    </form>
  );
}
