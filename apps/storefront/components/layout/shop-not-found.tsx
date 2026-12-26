import Footer from '@/components/layout/footer/footer';
import GoneOutOfStyle from '@/components/layout/gone-out-of-style';
import Header from '@/components/layout/header/header';
import ShopShell from '@/components/layout/shop-shell';

/** The browser tab's title for an address that leads nowhere. */
export const NOT_FOUND_TITLE = 'Not Found';

/** "This page has gone out of style", in the women's shop. Every not-found.tsx that has no page of its own to show renders it. */
export default function ShopNotFound() {
  return (
    <ShopShell header={<Header shop="women" />} footer={<Footer />}>
      <main id="main-content" tabIndex={-1}>
        <GoneOutOfStyle />
      </main>
    </ShopShell>
  );
}
