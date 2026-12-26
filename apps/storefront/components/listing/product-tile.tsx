'use client';

import { type RefObject, useRef, useState } from 'react';
import ProductCard from '@/components/ui/product-card';
import RoundButton from '@/components/ui/round-button';
import type { Tile } from '@/lib/data/types';
import { cardOf } from './card-of';

const SIZES =
  '(min-width: 1280px) 292px, (min-width: 1024px) calc(25vw - 21px), (min-width: 768px) calc(33vw - 24px), calc(50vw - 16px)';
const FIRST = 3;

type Pictures = Tile['pictures'];

function Strip({
  strip,
  pictures,
  opened,
  index,
  onScroll,
}: {
  strip: RefObject<HTMLUListElement | null>;
  pictures: Pictures;
  opened: boolean;
  index: number;
  onScroll: () => void;
}) {
  return (
    <ul ref={strip} className="tile-strip" role="list" tabIndex={-1} onScroll={onScroll}>
      {pictures.map((picture, i) => (
        <li key={picture.src}>
          {(i === 0 || opened) && (
            <img
              draggable="false"
              alt={picture.alt}
              sizes={SIZES}
              width="300"
              height="433"
              loading={i > 0 || index < FIRST ? 'eager' : 'lazy'}
              fetchPriority={i === 0 && index < FIRST ? 'high' : 'auto'}
              src={picture.src}
            />
          )}
        </li>
      ))}
    </ul>
  );
}

function Arrows({ at, last, onTurn }: { at: number; last: number; onTurn: (i: number) => void }) {
  return (
    <div className="tile-arrows">
      {at > 0 && (
        <RoundButton solid icon="chevronLeft" label="Previous picture" tabIndex={-1} onClick={() => onTurn(at - 1)} />
      )}
      {at < last && (
        <RoundButton solid icon="chevronRight" label="Next picture" tabIndex={-1} onClick={() => onTurn(at + 1)} />
      )}
    </div>
  );
}

const Steps = ({ pictures, at }: { pictures: Pictures; at: number }) => (
  <div className="tile-steps" aria-hidden="true">
    {pictures.map((picture, i) => (
      <i key={picture.src} data-here={i === at || undefined} />
    ))}
  </div>
);

/**
 * A product in a listing's grid: a card whose picture is a strip to swipe
 * through. A mouse over the card shows arrows for the strip, and the sizes in
 * stock until the strip moves; phones show how far along it is.
 */
export default function ProductTile({ tile, index, phone }: { tile: Tile; index: number; phone: boolean }) {
  const strip = useRef<HTMLUListElement>(null);
  const [at, setAt] = useState(0);
  const [opened, setOpened] = useState(false);
  const [pointing, setPointing] = useState(false);
  const [browsing, setBrowsing] = useState(false);
  const last = tile.pictures.length - 1;

  const point = (on: boolean) => {
    setPointing(on && !phone);
    setBrowsing(false);
  };
  const turnTo = (i: number) => {
    const ul = strip.current!;
    setOpened(true);
    setBrowsing(true);
    ul.scrollTo({ left: i * ul.clientWidth });
  };
  const settle = () => {
    const ul = strip.current!;
    if (ul.scrollLeft > 0) setOpened(true);
    setAt(Math.round(ul.scrollLeft / ul.clientWidth) || 0);
  };

  return (
    <li onMouseEnter={() => point(true)} onMouseLeave={() => point(false)}>
      <ProductCard
        product={{ ...cardOf(tile), hover: { picture: null, sizes: tile.inStock } }}
        pointing={pointing && !browsing}
        picture={<Strip strip={strip} pictures={tile.pictures} opened={opened} index={index} onScroll={settle} />}
      >
        {pointing && last > 0 && <Arrows at={at} last={last} onTurn={turnTo} />}
        {phone && last > 0 && <Steps pictures={tile.pictures} at={at} />}
      </ProductCard>
    </li>
  );
}
