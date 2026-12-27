'use client';

import { type ReactNode, useState } from 'react';
import MenuIcon from '@/components/icons/menu-icon';

let leftOpen = false;

export default function ListingBody({
  tree,
  filters,
  children,
}: {
  tree: ReactNode;
  filters: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(() => leftOpen);
  const toggle = () => {
    leftOpen = !open;
    setOpen(leftOpen);
  };
  return (
    <div className="catalog-body" data-categories={open ? 'open' : undefined}>
      <div className="catalog-bar" data-sticky-bar>
        {tree && (
          <button
            className="filter-chip filter-chip--all"
            type="button"
            data-testid="category-tree-toggle-button"
            aria-expanded={open}
            aria-controls="catalog-categories"
            onClick={toggle}
          >
            <MenuIcon />
            <span>Categories</span>
          </button>
        )}
        {filters}
      </div>
      <div className="catalog-columns">
        {tree && (
          <section
            id="catalog-categories"
            className="catalog-categories"
            aria-label="Categories"
            data-testid="category-tree-wrapper"
            hidden={!open}
          >
            {tree}
          </section>
        )}
        <div className="catalog-main">{children}</div>
      </div>
    </div>
  );
}
