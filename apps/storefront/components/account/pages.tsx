import type { ReactNode } from 'react';
import type { Product } from '@/components/home/types';
import ProductCard from '@/components/ui/product-card';
import ScrollCarousel from '@/components/ui/scroll-carousel';
import { brandNames, popularBrandNames } from '@/lib/data/brands';
import { siteHref } from '@/lib/data/links';
import type { AccountNotes } from '@/lib/data/types';
import closet from '@/seed/account/closet.json';
import follows from '@/seed/account/follows.json';
import AccountFrame from './account-frame';
import AddBrands from './add-brands';
import Addresses from './addresses';
import Assistant from './assistant';
import Boards from './boards';
import Details from './details';
import Favourites from './favourites';
import Following from './following';
import FromCloset from './from-closet';
import GiftCardForm from './gift-card-form';
import MessageChoices from './message-choices';
import { OrdersList, OwnedItems, Welcome } from './orders';
import { Go, Nothing, Rows } from './pieces';
import Privacy from './privacy';
import RadarBoards from './radar-boards';
import { NewReturn, ReturnsList } from './returns';
import { OWNED_PICTURES, SAVED_BOARD } from './saved-board';
import { Notifications, ProfileSwitch } from './small';
import Support from './support';

type Followed = { name: string; href: string; image: string };
const here = (list: Followed[]) => list.map((f) => ({ ...f, href: siteHref(f.href) }));
const brands = here(follows.brands);
const creators = here(follows.creators);
const names = (list: { name: string }[]) => list.map((x) => x.name);

const OVERVIEW = [
  { title: 'Orders', line: 'Track what’s on its way', href: '/myaccount/orders/' },
  { title: 'Returns', line: 'Send something back', href: '/returns/' },
  { title: 'Addresses', line: 'Where your parcels go', href: '/myaccount/addresses/' },
  { title: 'Your sizes', line: 'Fits that feel right', href: '/your-sizes/' },
  { title: 'Your brands', line: 'See more from them first', href: '/myaccount/preferences/' },
  { title: 'Your creators', line: 'New outfits as they land', href: '/myaccount/creators/' },
];

export function Overview({ name }: { name: string }) {
  return (
    <AccountFrame path="/myaccount/">
      <Welcome name={name} />
      <Rows rows={OVERVIEW} />
    </AccountFrame>
  );
}

function Recommended({ products }: { products: Product[] }) {
  return (
    <section className="account__section">
      <h2 className="section-title">Picked for you</h2>
      <p className="section-heading__line">New favourites, chosen to suit your style</p>
      <ScrollCarousel
        label="the carousel of products"
        className="carousel--flush"
        items={products.map((product) => ({ key: product.sku, node: <ProductCard product={product} /> }))}
      />
    </section>
  );
}

function WishList() {
  return (
    <main id="main-content" tabIndex={-1} className="wish-list">
      <Favourites />
      <Boards
        newHref={siteHref('/your-boards/new')}
        boards={[
          {
            name: 'Owned items',
            line: 'Everything you’ve bought',
            href: '/wardrobe/lists/owned/',
            pictures: OWNED_PICTURES,
          },
          {
            ...SAVED_BOARD,
            line: 'Your board',
            href: siteHref('/your-boards/2b787d4b-2acf-4c43-9972-855841f71f4c'),
          },
        ]}
      />
      <RadarBoards />
    </main>
  );
}

/** The account page at a path; null when it isn't one of these. */
export function accountPage(
  path: string,
  { notes, products, name }: { notes: AccountNotes; products: Product[]; name: string },
): ReactNode {
  const frame = (title: string, line: ReactNode, children: ReactNode) => (
    <AccountFrame path={path} title={title} line={line}>
      {children}
    </AccountFrame>
  );
  switch (path) {
    case '/your-notifications/':
      return frame('Your notifications', 'What’s new with your orders, favourites and brands', <Notifications />);
    case '/myaccount/orders/':
      return frame('Orders', 'Everything you’ve ordered, newest first', <OrdersList />);
    case '/returns/':
      return frame(
        'What would you like to return?',
        'Up to 14 days after delivery. We collect it from your door.',
        <>
          <NewReturn />
          <Rows
            rows={[
              {
                title: 'How to make a return',
                line: 'Every step, from the box to the refund',
                href: siteHref('/faq/how-can-i-return-my-order.html'),
              },
              {
                title: 'Return policy and conditions',
                line: 'What can come back, and when',
                href: siteHref('/faq/return-policy-and-conditions.html'),
              },
            ]}
          />
        </>,
      );
    case '/returns/your-returns/':
      return frame(
        'Returns',
        'Where each one is, and when your money comes back',
        <>
          <ReturnsList />
          <Rows
            rows={[
              {
                title: 'More about returns',
                line: 'Every step, from the box to the refund',
                href: siteHref('/faq/how-can-i-return-my-order.html'),
              },
              {
                title: 'Return policy and conditions',
                line: 'What can come back, and when',
                href: siteHref('/faq/return-policy-and-conditions.html'),
              },
            ]}
          />
        </>,
      );
    case '/myaccount/details/':
      return frame(
        'Personal details',
        'Who you are and how you sign in',
        <Details phoneInfo={notes.mobileNumberInfo} />,
      );
    case '/myaccount/addresses/':
      return frame('Addresses', 'Where your parcels go', <Addresses />);
    case '/myaccount/giftvouchers/':
      return frame(
        'Gift Cards',
        'Use them on fashion at checkout. They’re valid for five years from the day they’re bought and can’t be exchanged for cash.',
        <>
          <GiftCardForm />
          <section className="account__section">
            <h2 className="section-title">Asked and answered</h2>
            <p className="section-heading__line">
              All about Gift Cards, and <a href="/faq/Vouchers">more in Help</a>
            </p>
            <Rows
              rows={[
                {
                  title: 'How do I redeem a gift card?',
                  line: 'There are two ways to redeem your Brand gift card',
                  href: '/faq/Vouchers/how-to-redeem-a-gift-card.html',
                },
                {
                  title: 'Gift cards and vouchers general info',
                  line: 'Each voucher code may only be used once',
                  href: '/faq/Vouchers/gift-cards-and-vouchers-general-info.html',
                },
                {
                  title: 'What can I use my gift card for?',
                  line: 'Our updated gift card terms and conditions',
                  href: '/faq/Vouchers/what-can-i-use-my-gift-card-for.html',
                },
              ]}
            />
          </section>
        </>,
      );
    case '/messages/':
      return frame('Messages from us', 'You’re in control: choose what you’d like to hear about', <MessageChoices />);
    case '/myaccount/support/':
      return frame('Ask us something', 'A person reads every message and answers right here', <Support />);
    case '/wardrobe/lists/owned/':
      return frame(
        'Owned items',
        'What you’ve bought, ready to style again',
        <>
          <OwnedItems />
          <Recommended products={products} />
        </>,
      );
    case '/your-sizes/':
      return frame(
        'Your sizes',
        'Tell us about what fits, and find things in your size',
        <ul className="account-cards" role="list">
          <li className="account-card account-card--size bitten">
            <h2>From your closet</h2>
            <p>Add items you own that fit well</p>
            <div className="bite">
              <FromCloset {...closet} brands={{ popular: popularBrandNames(), all: brandNames() }} />
            </div>
          </li>
          <li className="account-card account-card--size bitten">
            <h2>From your orders</h2>
            <p>Tell us how recent purchases fit</p>
            <div className="bite">
              <Go href="/myaccount/orders/">See orders</Go>
            </div>
          </li>
        </ul>,
      );
    case '/myaccount/preferences/':
      return (
        <AccountFrame
          path={path}
          title="Your brands"
          line="Follow the ones you love to see more of what you like"
          action={<AddBrands brands={brandNames()} />}
        >
          <Following
            kind="brand"
            known={brands}
            others={names(creators)}
            nothing={
              <p className="account-lead">
                Looks like you aren’t following any brands. Add some now to see more of what you like.
              </p>
            }
          />
        </AccountFrame>
      );
    case '/myaccount/creators/':
      return frame(
        'Your creators',
        'The people whose outfits you want to see first',
        <Following
          kind="creator"
          known={creators}
          others={names(brands)}
          nothing={
            <Nothing
              first="Not following"
              second="anyone yet"
              action={
                <Go href="/get-the-look-women/" className="pill--key">
                  Get inspired
                </Go>
              }
            >
              Maybe it’s time to see who’s out there?
            </Nothing>
          }
        />,
      );
    case '/myaccount/recommendation-preferences/':
      return frame(
        'Skip the hunt, get the treasure',
        'Find hidden gems quicker. Help us recommend the perfect picks for you by keeping your preferences up to date.',
        <>
          <Rows
            rows={[
              {
                title: 'Brands you like',
                line: 'Follow brands to see more suggestions from your favourites',
                href: '/myaccount/preferences/',
              },
              {
                title: 'Sizes that fit',
                line: 'Tell us about what fits you well to find items in your sizes, faster',
                href: '/your-sizes/',
              },
              {
                title: 'Items you like',
                line: 'Heart today’s favourites to meet new future favourites',
                href: '/myprofile/',
              },
            ]}
          />
          <ProfileSwitch saved={notes.recommendationsSaved} />
        </>,
      );
    case '/myaccount/privacy/':
      return frame(
        'Request or delete data',
        <>
          Ask for a file of your data, or have it deleted and your account closed. How we store and process it is in our{' '}
          <a href="/brand-privacy-policy/">Privacy notice</a>.
        </>,
        <Privacy />,
      );
    case '/myprofile/':
      return <WishList />;
    case '/assistant/':
      return <Assistant name={name || 'there'} />;
  }
  return null;
}
