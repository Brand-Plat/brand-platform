'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { Icon } from '@/components/icons/icon';
import PillText from '@/components/ui/pill-text';

export default function LoadMoreStories({ next }: { next: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();
  return (
    <button
      className="pill"
      type="button"
      disabled={pending}
      onClick={() => start(() => router.push(`${pathname}?p=${next}`, { scroll: false }))}
    >
      <PillText>Load more stories</PillText>
      <span className="pill__arrow">
        <Icon name="plus" />
      </span>
    </button>
  );
}
