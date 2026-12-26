'use client';

import { useState } from 'react';
import ClosetFilterRow from '@/components/closet/closet-filter-row';
import type { Closet } from '@/components/creator/types';
import ProductCard from '@/components/ui/product-card';
import ScrollCarousel from '@/components/ui/scroll-carousel';
import { anyChosen, matches, sorted } from '@/lib/utils/closet-filters';
import { EMPTY, type Selection } from '@/lib/utils/filter-query';

const SHOWN = 30;

export default function ClosetFilter({ closet }: { closet: Closet }) {
  const pool = closet.pool ?? [];
  const filters = closet.filters ?? [];
  const [applied, setApplied] = useState<Selection>(EMPTY);
  const products = anyChosen(applied)
    ? sorted(
        pool.filter((i) => matches(i, applied)),
        applied.sort,
      )
        .slice(0, SHOWN)
        .map((i) => i.product)
    : closet.initial;
  return (
    <>
      {filters.length > 0 && <ClosetFilterRow filters={filters} items={pool} applied={applied} onApply={setApplied} />}
      {products.length > 0 ? (
        <ScrollCarousel
          key={JSON.stringify(applied)}
          label="a carousel of items"
          items={products.map((product, i) => ({
            key: `${product.href}-${i}`,
            node: <ProductCard product={product} />,
          }))}
        />
      ) : (
        <div className="closet-none">
          <p>
            Nothing here fits all of that. <span>Clear the filters and start again.</span>
          </p>
          <button type="button" className="pill pill--plain" onClick={() => setApplied(EMPTY)}>
            Clear filters
          </button>
        </div>
      )}
    </>
  );
}
