'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { setColourPreview, useColourPreview } from '@/components/product/colour-preview';
import SideDrawer, { DrawerHead } from '@/components/ui/side-drawer';

export type Colour = { name: string; image: string; href: string | null; preview?: string | null };

const PLACES = 6;
const larger = (image: string) => image.replace(/imwidth=\d+/, 'imwidth=762');

function Swatch({ colour, alt, image = colour.image }: { colour: Colour; alt: string; image?: string }) {
  const { name, href, preview } = colour;
  const picture = <img draggable={false} alt={alt} src={image} loading="lazy" />;
  if (!href) return <span className="swatch swatch--chosen">{picture}</span>;
  return (
    <a
      className="swatch"
      href={href}
      onPointerEnter={(e) => e.pointerType === 'mouse' && preview && setColourPreview({ name, image: preview })}
      onPointerLeave={() => setColourPreview(null)}
    >
      {picture}
    </a>
  );
}

/** "Colour:" and the name of this one, or of the one under the pointer. */
export function ColourName({ name }: { name: string }) {
  const preview = useColourPreview();
  return (
    <p className="colours__name">
      Colour: <strong>{preview?.name ?? name}</strong>
    </p>
  );
}

/**
 * A product's colours, its own first. Phones get them all in a row that
 * swipes; wider screens get one line of places, and "Select colour" in a
 * drawer for the ones that don't fit it.
 */
export default function ColourCarousel({ colours, current }: { colours: Colour[]; current: string }) {
  const more = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  useEffect(() => () => setColourPreview(null), []);

  const ordered = [...colours].sort((a, b) => Number(Boolean(a.href)) - Number(Boolean(b.href)));
  const fitting = ordered.length > PLACES ? PLACES - 1 : ordered.length;
  const hidden = ordered.length - fitting;

  return (
    <div className="colours">
      <ColourName name={current} />
      <ul className="colours__row" role="list" aria-label="Available colours">
        {ordered.map((colour, i) => (
          <li key={colour.image} className={i < fitting ? undefined : 'colours__rest'}>
            <Swatch colour={colour} alt={`${colour.href ? 'Unselected' : 'Selected'}, ${colour.name}`} />
          </li>
        ))}
        {hidden > 0 && (
          <li className="colours__more">
            <button
              ref={more}
              type="button"
              aria-label={`View all ${hidden} colours`}
              aria-haspopup="dialog"
              aria-expanded={open}
              onClick={() => setOpen(true)}
            >
              +{hidden}
            </button>
          </li>
        )}
      </ul>
      <SideDrawer
        open={open}
        onClose={close}
        id="select-colour-dialog"
        labelledBy="select-colour-heading"
        width={502}
        tall
        returnFocus={more}
      >
        <DrawerHead id="select-colour-heading" title="Select colour" onClose={close} />
        <ul className="colours__all" role="list">
          {ordered.map((colour) => (
            <li key={colour.image}>
              <Swatch colour={colour} alt={colour.name} image={larger(colour.image)} />
              <span aria-hidden="true">{colour.name}</span>
            </li>
          ))}
        </ul>
      </SideDrawer>
    </div>
  );
}
