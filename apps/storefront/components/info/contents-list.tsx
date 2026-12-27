'use client';

import { useEffect, useRef, useState } from 'react';

export type Chapter = { id: string; text: string; part: boolean };

const LINE = 150;
const BY_HAND = ['wheel', 'touchmove', 'keydown', 'pointerdown'] as const;

export default function ContentsList({ chapters }: { chapters: Chapter[] }) {
  const [here, setHere] = useState(chapters[0]?.id);
  const chosen = useRef(false);
  useEffect(() => {
    const look = () => {
      if (chosen.current) return;
      const passed = chapters.filter(({ id }) => {
        const top = document.getElementById(id)?.getBoundingClientRect().top;
        return top !== undefined && top <= LINE;
      });
      setHere((passed.at(-1) ?? chapters[0])?.id);
    };
    look();
    const letGo = () => {
      chosen.current = false;
    };
    window.addEventListener('scroll', look, { passive: true });
    for (const way of BY_HAND) window.addEventListener(way, letGo, { passive: true });
    return () => {
      window.removeEventListener('scroll', look);
      for (const way of BY_HAND) window.removeEventListener(way, letGo);
    };
  }, [chapters]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the marked link moves when the chapter changes.
  useEffect(() => {
    const link = document.querySelector<HTMLElement>('.info-side a[aria-current]');
    const list = link?.closest<HTMLElement>('.info-side');
    if (link && list) list.scrollTo({ top: link.offsetTop - list.clientHeight / 2 });
  }, [here]);
  return (
    <ul role="list">
      {chapters.map(({ id, text, part }) => (
        <li key={id} className={part ? 'is-part' : undefined}>
          <a
            href={`#${id}`}
            aria-current={id === here ? 'location' : undefined}
            onClick={() => {
              chosen.current = true;
              setHere(id);
            }}
          >
            {text}
          </a>
        </li>
      ))}
    </ul>
  );
}
