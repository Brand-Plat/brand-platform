'use client';

import { Fragment, type ReactNode, useCallback, useEffect, useState } from 'react';
import { DeliveryInfo } from '@/components/product/dialogs/delivery';
import { Manufacturing } from '@/components/product/dialogs/manufacturing';
import { RatingsInfo } from '@/components/product/dialogs/ratings-info';
import { Report } from '@/components/product/dialogs/report';
import { Reviews } from '@/components/product/dialogs/reviews';
import { Seller } from '@/components/product/dialogs/seller';
import { SizeGuide } from '@/components/product/dialogs/size-guide';
import { SizeRecommendation } from '@/components/product/dialogs/size-recommendation';
import type { ProductInfo } from '@/components/product/dialogs/types';
import type { ProductReviews, ProductSize, SizeChart } from '@/components/product/types';
import SiteDialog from '@/components/ui/site-dialog';

type Dialog = { label: string; size?: 'wide' | 'compact'; bodyClass?: string; content: ReactNode };

type Shown = { open: string[]; openings: Record<string, number> };

const opened = (name: string) => (was: Shown) =>
  was.open.includes(name)
    ? was
    : { open: [...was.open, name], openings: { ...was.openings, [name]: (was.openings[name] ?? 0) + 1 } };

function useDialogs() {
  const [{ open, openings }, setShown] = useState<Shown>({ open: [], openings: {} });
  const close = useCallback(() => setShown((was) => ({ ...was, open: was.open.slice(0, -1) })), []);
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const name = (e.target as Element).closest<HTMLElement>('[data-dialog]')?.dataset.dialog;
      if (name) setShown(opened(name));
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, []);
  return { open, openings, close };
}

/**
 * The product page's dialogs. Any button on it opens one by naming it in
 * data-dialog, also from inside another: they stack, and closing one shows the
 * one under it. Each opening starts afresh, also while the last one closes.
 */
export default function ProductDialogs({
  product,
  chart,
  reviews,
  recommendation,
}: {
  product: ProductInfo;
  chart: SizeChart | null;
  reviews: ProductReviews | null;
  recommendation: { brands: string[]; sizes: ProductSize[] } | null;
}) {
  const { open, openings, close } = useDialogs();

  const dialogs: Record<string, Dialog> = {
    reviews: { label: 'All reviews', bodyClass: 'reviews-dialog', content: <Reviews data={reviews} /> },
    ratings: { label: 'About ratings and reviews', content: <RatingsInfo /> },
    report: { label: 'Report a problem', content: <Report about="item" /> },
    'report-review': { label: 'Report a problem', content: <Report about="review" /> },
    manufacturing: { label: 'Manufacturing details', content: <Manufacturing brand={product.brand} /> },
    seller: { label: 'Sold and sent by us', content: <Seller /> },
    delivery: { label: 'Delivery', size: 'compact', content: <DeliveryInfo /> },
  };
  if (chart)
    dialogs['size-guide'] = {
      label: 'Size guide',
      size: 'wide',
      content: <SizeGuide chart={chart} product={product} />,
    };
  if (recommendation)
    dialogs['size-recommendation'] = {
      label: 'Which size should I take?',
      content: <SizeRecommendation {...recommendation} onClose={close} />,
    };

  return Object.entries(dialogs).map(([name, { content, ...rest }]) => (
    <SiteDialog key={name} open={open.includes(name)} onClose={close} {...rest}>
      <Fragment key={openings[name]}>{content}</Fragment>
    </SiteDialog>
  ));
}
