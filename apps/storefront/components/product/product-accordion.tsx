'use client';

import { type ReactNode, useId, useState } from 'react';
import ChevronDownIcon from '@/components/icons/chevron-down-icon';

/** One of the page's detail sections ("Material & care", "Details"): its heading opens and closes it. */
export default function ProductAccordion({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const contentId = useId();
  return (
    <section className="fold" id={`product-${id}`}>
      <h2>
        <button
          className="fold__head"
          type="button"
          aria-expanded={open}
          aria-controls={contentId}
          onClick={() => setOpen(!open)}
        >
          {title}
          <ChevronDownIcon up={open} />
        </button>
      </h2>
      <div className="fold__window" id={contentId} data-open={open || undefined}>
        <div className="fold__clip">
          <div className="fold__content">{children}</div>
        </div>
      </div>
    </section>
  );
}
