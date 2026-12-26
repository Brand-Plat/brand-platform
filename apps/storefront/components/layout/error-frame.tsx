'use server';

import Footer from '@/components/layout/footer/footer';
import Header from '@/components/layout/header/header';
import ShopShell from '@/components/layout/shop-shell';
import type { Shop } from '@/lib/utils/shop';

const SLOT = 'error-page-slot';

/**
 * The shop's frame (delivery bar, header, footer) with an empty slot for the
 * error page's content, for the error page to draw once a page has failed. The
 * header reads the sign-in cookie, which only the server can, and an error page
 * runs in the browser, so it asks for the frame here. `shop` comes from the
 * browser: anything but "men" or "kids" gets the women's header.
 */
export async function errorFrame(shop: unknown) {
  const which: Shop = shop === 'men' || shop === 'kids' ? shop : 'women';
  return (
    <ShopShell header={<Header shop={which} />} footer={<Footer />}>
      <main id="main-content" tabIndex={-1}>
        <div id={SLOT} />
      </main>
    </ShopShell>
  );
}
