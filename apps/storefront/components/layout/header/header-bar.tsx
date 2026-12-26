import LogoNotch from '@/components/layout/logo-notch';
import SignedIn from '@/components/session/signed-in';
import { accountHref, firstNameOf, getCustomer } from '@/lib/auth/session';
import { withCategoriesMarked, withSiteHrefs } from '@/lib/data/links';
import { type Shop, shops } from '@/lib/utils/shop';
import categories from '@/seed/navigation/categories.json';
import mobileMenu from '@/seed/navigation/mobile-menu.json';
import AccountMenu from './account-menu';
import CategoryNavigation from './category-navigation';
import FavouritesMenu from './favourites-menu';
import HeroSearch from './hero-search';
import type { Categories, MobileMenu } from './menu-types';
import MiniCart from './mini-cart';
import MobileNavigation from './mobile-navigation';
import NotificationsMenu from './notifications-menu';

const MENUS = categories as Categories;
const PHONE_MENU = mobileMenu as MobileMenu;

/**
 * The header, the same on every page: the logo in its notch, the shops, search,
 * account, wish list and bag, and the shop's categories, whose menu slides down
 * over it. Phones get one menu for it all, and search on a row of its own. It
 * lies on blue: the home pages' photo (ClubHero) or, everywhere else, the bar in
 * Header.
 *
 * shop "general": pages that belong to no shop (story pages): no shop is
 * marked, the menu covers them all and search looks in women's.
 * onCategory: on a category page, whose menus switch to another category without a reload.
 */
export default async function HeaderBar({
  shop,
  onCategory = false,
}: {
  shop: Shop | 'general';
  onCategory?: boolean | undefined;
}) {
  const menu = <T extends object>(data: T): T =>
    onCategory ? withCategoriesMarked(withSiteHrefs(data)) : withSiteHrefs(data);
  const customer = await getCustomer();
  const own = shop === 'general' ? 'women' : shop;
  return (
    <>
      <LogoNotch href={shop === 'general' ? '/' : `/${shop}-home/`} titleId="header-logo-title" />
      <header data-testid="header" className="club-hero__header">
        <div className="header-row">
          <nav className="shop-tabs" aria-label="Shop Selector">
            {(['women', 'men', 'kids'] as const).map((name) => (
              <a key={name} href={`/${name}-home/`} aria-current={name === shop ? 'page' : undefined}>
                {shops[name].label}
              </a>
            ))}
          </nav>
          <MobileNavigation navigation={menu(PHONE_MENU)} initialGroup={shops[own].label} />
          <div className="header-row__end">
            <HeroSearch action={`/${own}`} shop={own} main />
            <div className="header-icons">
              <AccountMenu
                accountHref={accountHref(customer !== null)}
                visitor={customer && { name: firstNameOf(customer), picture: customer.picture }}
              />
              <SignedIn>
                <NotificationsMenu />
              </SignedIn>
              <FavouritesMenu />
              <MiniCart />
            </div>
          </div>
        </div>
        <CategoryNavigation categories={menu(MENUS[shop === 'general' ? 'general' : shops[shop].key])} />
        <div className="header-search-row">
          <HeroSearch action={`/${own}`} shop={own} />
        </div>
      </header>
    </>
  );
}
