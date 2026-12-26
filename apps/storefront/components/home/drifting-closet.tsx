'use client';

import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/icons/icon';

export default function DriftingCloset({ columns }: { columns: string[][] }) {
  const root = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(true);
  const [onScreen, setOnScreen] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry!.isIntersecting));
    if (root.current) observer.observe(root.current);
    return () => observer.disconnect();
  }, []);
  return (
    <>
      <div ref={root} className={`drift${playing && onScreen ? ' is-playing' : ''}`} aria-hidden="true">
        {columns.map((pictures, c) => (
          <div key={c} className="drift__column">
            {[...pictures, ...pictures].map((src, i) => (
              <img key={i} src={src} alt="" loading="lazy" draggable={false} />
            ))}
          </div>
        ))}
      </div>
      <button
        type="button"
        className="spotlight__pause"
        aria-label={playing ? 'Pause the moving pictures' : 'Play the moving pictures'}
        onClick={() => setPlaying((on) => !on)}
      >
        <Icon name={playing ? 'pause' : 'playCircle'} />
      </button>
    </>
  );
}
