'use client';

import Link, { useLinkStatus } from 'next/link';
import { type ComponentProps, useEffect, useState } from 'react';

function Switching() {
  const { pending } = useLinkStatus();
  useEffect(() => {
    if (!pending) return;
    const page = document.documentElement;
    page.dataset.switching = '';
    return () => {
      delete page.dataset.switching;
    };
  }, [pending]);
  return null;
}

/** Whether a menu's link was marked as one to a category page (withCategoriesMarked, lib/data/links.ts). */
export const isSoft = (link: object) => 'soft' in link && link.soft === true;

type Props = Omit<ComponentProps<typeof Link>, 'href' | 'prefetch' | 'scroll'> & {
  href: string | undefined;
  soft?: boolean;
  stay?: boolean;
};

export default function SoftLink({ soft = false, stay = false, href, children, ...rest }: Props) {
  const [near, setNear] = useState(false);
  if (!soft || !href)
    return (
      <a href={href} {...rest}>
        {children}
      </a>
    );
  return (
    <Link
      href={href}
      prefetch={near}
      scroll={!stay}
      {...rest}
      onPointerEnter={() => setNear(true)}
      onFocus={() => setNear(true)}
    >
      {children}
      <Switching />
    </Link>
  );
}
