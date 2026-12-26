import type { ComponentProps } from 'react';
import SoftLink from '@/components/ui/soft-link';
import { isCategory, siteHref } from '@/lib/data/links';

/** A category page's link to anywhere in the shop: another category opens without a reload. */
export default function CategoryLink({
  href,
  ...rest
}: Omit<ComponentProps<typeof SoftLink>, 'soft' | 'href'> & { href: string }) {
  const to = siteHref(href);
  return <SoftLink href={to} soft={isCategory(to)} {...rest} />;
}
