'use client';

import { type CSSProperties, useEffect, useState } from 'react';
import { upTo } from '@/lib/utils/keyed';

const WORDMARK = 'brand';

const TILTS = [-9, 7, -4, 10, -7, 5, -10, 8, -5, 3];

const INTRO_LOOKS = [
  { src: '/images/home/feed/women-home/explore-boards/explore-boards-1.jpeg', x: -0.08, y: 0.03, backdrop: '#eeeff3' },
  { src: '/images/home/feed/women-home/explore-boards/explore-boards-2.jpeg', x: 0.06, y: 0.05, backdrop: '#f3f3ea' },
  { src: '/images/home/feed/women-home/explore-boards/explore-boards-3.jpeg', x: 0.1, y: -0.08, backdrop: '#eeeff3' },
  { src: '/images/home/feed/women-home/explore-boards/explore-boards-4.jpeg', x: -0.07, y: 0.02, backdrop: '#f3f3ea' },
  { src: '/images/home/feed/women-home/explore-boards/explore-boards-5.jpeg', x: 0.04, y: 0.07, backdrop: '#eeeff3' },
  { src: '/images/home/feed/women-home/explore-boards/explore-boards-6.jpeg', x: 0.09, y: 0.03, backdrop: '#f3f3ea' },
  { src: '/images/home/feed/women-home/explore-boards/explore-boards-7.jpeg', x: 0.05, y: -0.06, backdrop: '#eeeff3' },
  { src: '/images/home/feed/women-home/explore-boards/explore-boards-8.jpeg', x: -0.04, y: 0.07, backdrop: '#f3f3ea' },
  { src: '/images/home/feed/women-home/explore-boards/explore-boards-9.jpeg', x: -0.07, y: -0.04, backdrop: '#eeeff3' },
  { src: '/images/home/banners/home-1.jpeg', x: 0, y: 0, backdrop: '#f3f3ea' },
] as const;

function useIntro() {
  const [visible, setVisible] = useState(true);
  const [interactive, setInteractive] = useState(true);

  useEffect(() => {
    if (!visible || document.documentElement.dataset.skipPreloader === '1') {
      setVisible(false);
      return;
    }

    let blocked = true;
    const blockScroll = (e: Event) => {
      if (blocked) e.preventDefault();
    };
    window.addEventListener('wheel', blockScroll, { passive: false });
    window.addEventListener('touchmove', blockScroll, { passive: false });

    const releaseTimer = window.setTimeout(() => {
      blocked = false;
      setInteractive(false);
    }, 2400);

    const doneTimer = window.setTimeout(() => {
      setVisible(false);
    }, 2700);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        blocked = false;
        window.clearTimeout(releaseTimer);
        window.clearTimeout(doneTimer);
        setVisible(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);

    return () => {
      blocked = false;
      window.clearTimeout(releaseTimer);
      window.clearTimeout(doneTimer);
      window.removeEventListener('wheel', blockScroll);
      window.removeEventListener('touchmove', blockScroll);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [visible]);

  return { visible, interactive };
}

function Lockup() {
  return (
    <div className="site-preloader__lockup-out">
      <div className="site-preloader__lockup">
        <div className="site-preloader__word" aria-hidden="true">
          <span className="site-preloader__word-row">
            {upTo(WORDMARK.length).map((place) => (
              <span key={place} className="site-preloader__glyph">
                <span className="site-preloader__glyph-ink" style={{ '--i': place } as CSSProperties}>
                  {WORDMARK[place]}
                </span>
              </span>
            ))}
          </span>
        </div>

        <div className="site-preloader__art" aria-hidden="true">
          {INTRO_LOOKS.map(({ src, x, y, backdrop }, index) => (
            <span
              key={src}
              className="site-preloader__layer"
              style={
                {
                  '--layer-x': `${x}em`,
                  '--layer-y': `${y}em`,
                  '--look-bg': backdrop,
                  '--tilt': `${TILTS[index]}deg`,
                  zIndex: index + 1,
                } as CSSProperties
              }
            >
              <span className="site-preloader__face" style={{ '--i': index } as CSSProperties}>
                <img
                  src={src}
                  alt=""
                  width={480}
                  height={480}
                  loading="eager"
                  decoding="async"
                  fetchPriority={index === 0 ? 'high' : 'auto'}
                />
              </span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function SitePreloader() {
  const { visible, interactive } = useIntro();
  if (!visible) return null;

  return (
    <section
      className="site-preloader"
      aria-label="Collection introduction"
      style={{ pointerEvents: interactive ? 'auto' : 'none' }}
    >
      <div className="site-preloader__bg" aria-hidden="true" />
      <Lockup />

      <div className="site-preloader__progress" aria-hidden="true">
        <div className="site-preloader__travel">
          <span className="site-preloader__count" />
        </div>
        <div className="site-preloader__line" />
      </div>
    </section>
  );
}
