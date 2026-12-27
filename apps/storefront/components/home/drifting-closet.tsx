'use client';

import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/icons/icon';
import { keyed } from '@/lib/utils/keyed';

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
        {keyed(columns, (pictures) => pictures.join(' ')).map(({ key: column, item: pictures }) => (
          <div key={column} className="drift__column">
            {keyed([...pictures, ...pictures], (src) => src).map(({ key, item: src }) => (
              <img key={key} src={src} alt="" loading="lazy" draggable={false} />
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
