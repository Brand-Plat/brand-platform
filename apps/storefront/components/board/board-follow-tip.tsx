'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import BubbleTail from '@/components/ui/bubble-tail';
import RoundButton from '@/components/ui/round-button';
import { useClickAway } from '@/lib/hooks/use-click-away';

const KEY = 'board-follow-tip';
const AFTER_MS = 3500;
const WIDTH = 320;
const GAP = 18;
const MARGIN = 8;

type Place = { left: number; top: number; tail: number };

function placeUnder(button: HTMLElement): Place {
  const box = button.getBoundingClientRect();
  const middle = box.left + box.width / 2;
  const room = document.documentElement.clientWidth - WIDTH - MARGIN;
  const left = Math.max(MARGIN, Math.min(middle - WIDTH / 2, room));
  return { left: left + window.scrollX, top: box.bottom + GAP + window.scrollY, tail: middle - left };
}

export default function BoardFollowTip({ owner }: { owner: string }) {
  const [place, setPlace] = useState<Place | null>(null);
  const tip = useRef<HTMLDivElement>(null);
  const ours = owner.toLowerCase() === 'brand';
  const close = useCallback(() => setPlace(null), []);
  useClickAway(tip, place !== null, close);

  useEffect(() => {
    if (localStorage.getItem(KEY)) return;
    const timer = window.setTimeout(() => {
      const button = document.querySelector<HTMLElement>('button[aria-label="Follow board"]');
      if (!button) return;
      setPlace(placeUnder(button));
      localStorage.setItem(KEY, 'seen');
    }, AFTER_MS);
    return () => window.clearTimeout(timer);
  }, []);

  if (!place) return null;
  const title = ours ? 'Don’t miss what’s next' : `Keep up with ${owner}'s board`;
  return createPortal(
    <div
      ref={tip}
      className="board-tip pop"
      role="dialog"
      aria-label={title}
      style={{ left: place.left, top: place.top, width: WIDTH }}
    >
      <BubbleTail x={place.tail} />
      <strong>{title}</strong>
      <p>
        {ours
          ? 'Follow this board and we’ll tell you when something is added'
          : 'Follow it and we’ll tell you when they add something'}
      </p>
      <RoundButton icon="close" label="Close" onClick={close} />
    </div>,
    document.body,
  );
}
