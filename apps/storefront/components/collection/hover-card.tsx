'use client';

import { useState } from 'react';
import type { Product } from '@/components/home/types';
import ProductCard from '@/components/ui/product-card';

/** A collection's product card, which shows its next picture and its sizes while a mouse points at it. */
export default function HoverCard({ product, phone }: { product: Product; phone: boolean }) {
  const [pointing, setPointing] = useState(false);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: pointing only previews what the card's own link leads to; there is nothing to press here.
    <div onMouseEnter={() => setPointing(!phone)} onMouseLeave={() => setPointing(false)}>
      <ProductCard product={product} pointing={pointing} />
    </div>
  );
}
