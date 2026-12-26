import type { ReactNode } from 'react';
import { PhoneAppBanner } from '@/components/layout/phone-only';
import BackToTop from '@/components/ui/back-to-top';
import FashionAssistant from '@/components/ui/fashion-assistant';
import SkipLinks from '@/components/ui/skip-links';

/** The frame of the shop's inner pages: skip links, header, the page, footer and what floats over them. */
export default function ShopShell({
  header,
  footer,
  belowHeader,
  appBanner = false,
  theme = '',
  assistant = false,
  children,
}: {
  header: ReactNode;
  footer: ReactNode;
  belowHeader?: ReactNode;
  appBanner?: boolean;
  theme?: string | undefined;
  assistant?: boolean;
  children: ReactNode;
}) {
  return (
    <div id="top" tabIndex={-1} className={theme || undefined}>
      <SkipLinks assistant={assistant} />
      {appBanner && <PhoneAppBanner />}
      {header}
      {belowHeader}
      {children}
      {footer}
      <BackToTop />
      {assistant && <FashionAssistant />}
    </div>
  );
}
