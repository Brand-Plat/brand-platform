'use client';

import { type ReactNode, type RefObject, useEffect, useRef, useState } from 'react';
import RoundButton from '@/components/ui/round-button';
import { moreAfter, slideList } from '@/lib/utils/carousel';

const STILL_MS = 250;
const PICTURE = '[data-card-type="media"]';

const listIn = (box: RefObject<HTMLDivElement | null>) => box.current?.querySelector('ul') ?? null;

function useWays(box: RefObject<HTMLDivElement | null>) {
  const [ways, setWays] = useState({ back: false, on: false });

  useEffect(() => {
    const list = listIn(box);
    if (!list) return;
    const look = () => {
      const back = list.scrollLeft > 1;
      const on = moreAfter(list);
      setWays((was) => (was.back === back && was.on === on ? was : { back, on }));
      const picture = list.querySelector(PICTURE)?.getBoundingClientRect();
      const top = box.current!.getBoundingClientRect().top;
      const middle = picture ? `${picture.top - top + picture.height / 2}px` : '50%';
      box.current!.style.setProperty('--carousel-middle', middle);
    };
    const sizes = new ResizeObserver(look);
    sizes.observe(list);
    if (list.firstElementChild) sizes.observe(list.firstElementChild);
    let still = 0;
    const moving = () => {
      box.current?.setAttribute('data-moving', '');
      window.clearTimeout(still);
      still = window.setTimeout(() => box.current?.removeAttribute('data-moving'), STILL_MS);
      look();
    };
    list.addEventListener('scroll', moving, { passive: true });
    return () => {
      sizes.disconnect();
      window.clearTimeout(still);
      list.removeEventListener('scroll', moving);
    };
  }, [box]);

  return ways;
}

/**
 * Puts previous and next buttons over the row of cards (a <ul>) inside it, half
 * way down the cards' pictures. Each is there only while there are cards that
 * way, out of sight while the row moves, and only for a mouse: fingers swipe
 * the row (.carousel, pieces.css).
 */
export default function Carousel({ children, className = '' }: { children: ReactNode; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const ways = useWays(box);

  const move = (direction: number) => {
    const list = listIn(box);
    if (list) slideList(list, direction);
  };
  return (
    <div ref={box} className={`carousel ${className}`.trim()}>
      {children}
      {ways.back && (
        <RoundButton
          icon="chevronLeft"
          label="Previous"
          solid
          tabIndex={-1}
          className="carousel__button carousel__button--back"
          onClick={() => move(-1)}
        />
      )}
      {ways.on && (
        <RoundButton
          icon="chevronRight"
          label="Next"
          solid
          tabIndex={-1}
          className="carousel__button carousel__button--on"
          onClick={() => move(1)}
        />
      )}
    </div>
  );
}
