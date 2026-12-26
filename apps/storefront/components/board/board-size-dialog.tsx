'use client';

import { useId, useState } from 'react';
import type { CardSizes } from '@/app/api/card-sizes/route';
import type { ProductSize } from '@/components/product/types';
import SiteDialog from '@/components/ui/site-dialog';

const SYSTEMS = ['EU', 'Brand'] as const;

/**
 * "Choose a size" for a board's item: its picture beside its sizes, a row
 * each. Where the brand's own sizes differ ("M" for "10-12"), tabs switch
 * between the two. BoardActions adds the one picked.
 */
export default function BoardSizeDialog({
  open,
  name,
  sizes,
  reminder,
  onPick,
  onClose,
}: {
  open: boolean;
  name: string;
  sizes: CardSizes | null;
  reminder: string | null;
  onPick: (size: ProductSize) => void;
  onClose: () => void;
}) {
  const [system, setSystem] = useState<(typeof SYSTEMS)[number]>('EU');
  const id = useId();
  const list = sizes?.sizes ?? [];
  const tabs = list.some((size) => size.brandLabel);
  return (
    <SiteDialog open={open} onClose={onClose} size="wide" label={`More options ${name}`} raw>
      <div className="board-sizes">
        {sizes?.picture && <img draggable={false} alt={sizes.picture.alt} src={sizes.picture.src} />}
        <div>
          <h2 id={id}>Choose a size</h2>
          {tabs && (
            <div className="board-sizes__systems" role="tablist" aria-label="Size system">
              {SYSTEMS.map((each) => (
                <button
                  key={each}
                  type="button"
                  role="tab"
                  id={`${id}-${each}`}
                  aria-controls={`${id}-sizes`}
                  aria-selected={each === system}
                  tabIndex={each === system ? 0 : -1}
                  onClick={() => setSystem(each)}
                  onKeyDown={(e) => {
                    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
                    const other = SYSTEMS.find((one) => one !== system)!;
                    setSystem(other);
                    document.getElementById(`${id}-${other}`)?.focus();
                  }}
                >
                  {each}
                </button>
              ))}
            </div>
          )}
          <div
            id={`${id}-sizes`}
            className="board-sizes__list"
            {...(tabs && { role: 'tabpanel', 'aria-labelledby': `${id}-${system}` })}
          >
            <ul className="size-rows" role="list" aria-label="Sizes">
              {list.map((size) => (
                <li key={size.sku}>
                  <button
                    type="button"
                    data-testid="option-menu-button"
                    data-sold-out={!size.available || undefined}
                    onClick={() => onPick(size)}
                  >
                    <strong>{system === 'Brand' ? (size.brandLabel ?? size.label) : size.label}</strong>
                    {size.available ? (
                      <small>{size.note}</small>
                    ) : reminder === size.sku ? (
                      <span>Reminder on</span>
                    ) : (
                      <span className="underlined">Set a reminder</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </SiteDialog>
  );
}
