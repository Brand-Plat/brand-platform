'use client';

import { useCallback, useEffect, useState } from 'react';
import InfoIcon from '@/components/icons/info-icon';
import SiteDialog from '@/components/ui/site-dialog';
import SkipOver from '@/components/ui/skip-over';
import WelcomeSlider, { type WelcomeSlide } from './welcome-slider';

export type WelcomeContent = {
  start: string;
  shops: { label: string; href: string; target: string }[];
  slides: WelcomeSlide[];
};

/**
 * The welcome page (app/(shop)/page.tsx, seed/content/home/welcome.json): a
 * slide show with the words that go with the picture on screen, and "Where would
 * you like to start?" with a button per shop. Phones get those buttons first.
 */
export default function Welcome({ content: { start, shops, slides } }: { content: WelcomeContent }) {
  const [active, setActive] = useState(0);
  const [loaded, setLoaded] = useState<ReadonlySet<number>>(() => new Set([0, 1]));
  const [playing, setPlaying] = useState(false);
  const [reading, setReading] = useState(false);
  const slide = slides[active];

  useEffect(() => setPlaying(true), []);

  const show = useCallback(
    (index: number) => {
      setActive(index);
      setLoaded((before) => new Set([...before, index, (index + 1) % slides.length]));
    },
    [slides.length],
  );

  return (
    <section className="welcome" aria-label={start}>
      {slide && (
        <>
          <SkipOver label="a carousel of items">
            <WelcomeSlider
              slides={slides}
              active={active}
              loaded={loaded}
              playing={playing && !reading}
              onChange={show}
              onPlay={setPlaying}
            />
          </SkipOver>
          <div className="welcome__words" aria-live={playing ? 'off' : 'polite'}>
            <div>
              <h2 className="welcome__title">{slide.title}</h2>
              <p>{slide.subtitle}</p>
            </div>
            {slide.info && (
              <button
                type="button"
                className="section-heading__info"
                aria-label="info"
                aria-haspopup="dialog"
                aria-expanded={reading}
                onClick={() => setReading(true)}
              >
                <InfoIcon />
              </button>
            )}
          </div>
        </>
      )}
      <div className="welcome__start">
        <p>{start}</p>
        {shops.map((shop) => (
          <a key={shop.target} className="wide-button" href={shop.href}>
            {shop.label}
          </a>
        ))}
      </div>
      <SiteDialog
        open={reading && !!slide?.info}
        onClose={() => setReading(false)}
        size="compact"
        label={slide?.title ?? start}
      >
        <p className="welcome__info">{slide?.info}</p>
      </SiteDialog>
    </section>
  );
}
