'use client';

import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/icons/icon';
import SkipOver from '@/components/ui/skip-over';
import { upTo } from '@/lib/utils/keyed';

const EACH = 6000;

export default function HeroSlider({ slides }: { slides: ReactNode[] }) {
  const row = useRef<HTMLUListElement>(null);
  const [at, setAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const last = slides.length - 1;
  const show = useCallback((index: number) => row.current?.scrollTo({ left: index * row.current.clientWidth }), []);

  useEffect(() => setPlaying(true), []);
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => show(at === last ? 0 : at + 1), EACH);
    return () => window.clearInterval(timer);
  }, [playing, at, last, show]);

  return (
    <div className="hero-slides">
      <SkipOver label="a carousel of items">
        <ul
          ref={row}
          role="list"
          onScroll={({ currentTarget: ul }) => setAt(Math.round(ul.scrollLeft / ul.clientWidth))}
        >
          {upTo(slides.length).map((place) => (
            <li key={place}>{slides[place]}</li>
          ))}
        </ul>
      </SkipOver>
      <div className="hero-slides__controls bite bite--top">
        <button type="button" aria-label="previous image" disabled={at === 0} onClick={() => show(at - 1)}>
          <Icon name="chevronLeft" />
        </button>
        <span>
          <span aria-hidden="true">
            {at + 1}/{slides.length}
          </span>
          <span className="brand-sr-only">
            {at + 1} of {slides.length}
          </span>
        </span>
        <button type="button" aria-label="next image" disabled={at === last} onClick={() => show(at + 1)}>
          <Icon name="chevronRight" />
        </button>
        <button type="button" aria-label={playing ? 'pause' : 'play'} onClick={() => setPlaying(!playing)}>
          {playing ? <span className="hero-slides__pause" aria-hidden="true" /> : <Icon name="play" />}
        </button>
      </div>
    </div>
  );
}
