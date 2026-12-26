'use client';

import { usePathname, useRouter } from 'next/navigation';
import ClosetFilterRow from '@/components/closet/closet-filter-row';
import { type ClosetMatchable, closetQuery } from '@/lib/utils/closet-filters';
import type { FilterButton, Selection } from '@/lib/utils/filter-query';

export default function ClosetFilterBar({
  collection,
  filters,
  items,
  applied,
}: {
  collection: string;
  filters: FilterButton[];
  items: ClosetMatchable[];
  applied: Selection;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const apply = (sel: Selection) => {
    const query = closetQuery(sel);
    const next = `${pathname}?collection=${collection}${query ? `&${query}` : ''}`;
    if (closetQuery(applied) !== query) router.push(next, { scroll: false });
  };
  return <ClosetFilterRow filters={filters} items={items} applied={applied} onApply={apply} />;
}
