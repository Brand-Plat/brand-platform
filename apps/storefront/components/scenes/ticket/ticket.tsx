'use client';

import { type CSSProperties, Fragment, type PointerEvent, useEffect, useMemo, useRef, useState } from 'react';
import { barcode } from '@/lib/scenes/ticket/barcode';
import { createPaper } from '@/lib/scenes/ticket/create';
import { nameFit, nameLines, ticketOutline } from '@/lib/scenes/ticket/outline';
import { keyed } from '@/lib/utils/keyed';

const PAPER = { paper: '#ffffff', ink: '#c9e6fa', grain: 0.5 };
const DRIFT = 0.4;
const LEAN = 9;

export type TicketWords = {
  top: [string, string];
  name: string;
  foot: string[];
  number: string;
};

function Paper() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const canvas = document.createElement('canvas');
    host.current!.append(canvas);
    const paper = createPaper(canvas, PAPER);
    if (!paper) canvas.remove();
    paper?.setSpeed(DRIFT);
    return () => {
      paper?.dispose();
      canvas.remove();
    };
  }, []);
  return <div ref={host} className="ticket__paper" />;
}

function Barcode({ number }: { number: string }) {
  const { bars, length } = useMemo(() => barcode(number), [number]);
  return (
    <div className="ticket__code" aria-hidden="true">
      <svg viewBox={`0 0 1 ${length}`} preserveAspectRatio="none" aria-hidden="true">
        <path d={bars.map(({ at, size }) => `M0 ${at}h1v${size}H0z`).join('')} />
      </svg>
      <span>{number}</span>
    </div>
  );
}

/** width: in CSS pixels; everything on the ticket scales with it. */
export default function Ticket({ words, width }: { words: TicketWords; width: number }) {
  const lean = useRef<HTMLDivElement>(null);
  const [held, setHeld] = useState(false);
  const outline = useMemo(() => `path("${ticketOutline(width)}")`, [width]);
  const lines = nameLines(words.name);

  const onMove = (e: PointerEvent) => {
    const el = lean.current!;
    const box = el.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width;
    const y = (e.clientY - box.top) / box.height;
    el.style.setProperty('--lean-x', `${(1 - 2 * y) * LEAN}deg`);
    el.style.setProperty('--lean-y', `${(2 * x - 1) * LEAN}deg`);
    el.style.setProperty('--shine-x', `${x * 100}%`);
    el.style.setProperty('--shine-y', `${y * 100}%`);
  };

  return (
    <div
      ref={lean}
      className={`ticket${held ? ' is-held' : ''}`}
      style={{ '--w': `${width}px`, '--fit': nameFit(lines), '--outline': outline } as CSSProperties}
      onPointerEnter={() => setHeld(true)}
      onPointerMove={onMove}
      onPointerLeave={() => setHeld(false)}
    >
      <div className="ticket__body">
        <Paper />
        <div className="ticket__tear" />
        <div className="ticket__print">
          <p className="ticket__top">{words.top.join('\n')}</p>
          <div className="ticket__name">
            {keyed(lines, (line) => line).map(({ key, item: line }) => (
              <div key={key}>{line}</div>
            ))}
          </div>
          <p className="ticket__foot">
            {keyed(words.foot, (part) => part).map(({ key, item: part }, i) => (
              <Fragment key={key}>
                {i > 0 && ' · '}
                {part}
              </Fragment>
            ))}
          </p>
          <Barcode number={words.number} />
        </div>
      </div>
      <div className="ticket__shine" />
    </div>
  );
}
