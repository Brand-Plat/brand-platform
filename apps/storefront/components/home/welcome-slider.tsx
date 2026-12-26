'use client';

import { useEffect } from 'react';
import { Icon } from '@/components/icons/icon';
import RoundButton from '@/components/ui/round-button';

export type WelcomeSlide = {
  alt: string;
  src: string;
  wide: string;
  title: string;
  subtitle: string;
  info?: string;
};

const SHOW_FOR_MS = 5000;

/**
 * The welcome page's pictures, one fading into the next: by itself while
 * `playing`, or by its arrows and dots. `loaded` are the ones to draw; the
 * others wait until they are next, so the page doesn't fetch them all at once.
 */
export default function WelcomeSlider({
  slides,
  active,
  loaded,
  playing,
  onChange,
  onPlay,
}: {
  slides: WelcomeSlide[];
  active: number;
  loaded: ReadonlySet<number>;
  playing: boolean;
  onChange: (index: number) => void;
  onPlay: (playing: boolean) => void;
}) {
  const last = slides.length - 1;

  useEffect(() => {
    if (!playing) return;
    const next = window.setTimeout(() => onChange(active === last ? 0 : active + 1), SHOW_FOR_MS);
    return () => window.clearTimeout(next);
  }, [playing, active, last, onChange]);

  return (
    <div className="welcome__pictures">
      {slides.map(
        (slide, i) =>
          loaded.has(i) && (
            <picture key={slide.src} data-shown={i === active || undefined} aria-hidden={i !== active}>
              <source srcSet={slide.wide} media="(min-width: 1024px)" />
              <img src={slide.src} alt={slide.alt} draggable={false} />
            </picture>
          ),
      )}
      {active > 0 && (
        <RoundButton
          icon="arrowLeft"
          label="previous image"
          solid
          className="welcome__arrow welcome__arrow--back"
          onClick={() => onChange(active - 1)}
        />
      )}
      {active < last && (
        <RoundButton
          icon="arrowRight"
          label="next image"
          solid
          className="welcome__arrow welcome__arrow--on"
          onClick={() => onChange(active + 1)}
        />
      )}
      <div className="welcome__dots">
        {slides.map((slide, i) => (
          <button
            key={slide.src}
            type="button"
            aria-label={`Picture ${i + 1} of ${slides.length}`}
            aria-current={i === active}
            onClick={() => onChange(i)}
          />
        ))}
      </div>
      <button
        type="button"
        className="welcome__pause"
        aria-label={playing ? 'Pause the pictures' : 'Play the pictures'}
        onClick={() => onPlay(!playing)}
      >
        <Icon name={playing ? 'pause' : 'play'} />
      </button>
    </div>
  );
}
