import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { accountPage } from '@/components/account/pages';
import InfoPage from '@/components/info/info-page';
import LandingPage from '@/components/landing/landing-page';
import Footer from '@/components/layout/footer/footer';
import Header from '@/components/layout/header/header';
import MoreLinks from '@/components/layout/more-links';
import { NOT_FOUND_TITLE } from '@/components/layout/shop-not-found';
import ShopShell from '@/components/layout/shop-shell';
import ListingRoute from '@/components/listing/listing-route';
import ProductPage from '@/components/product/product-page';
import RecommendationsInfo from '@/components/ui/recommendations-info';
import { getDevice } from '@/lib/auth/device';
import { firstNameOf, getCustomer, isSignedIn, signInHref } from '@/lib/auth/session';
import { getBagRows } from '@/lib/data/bag-rows';
import { brandNames } from '@/lib/data/brands';
import { getWritten } from '@/lib/data/content-pages';
import { getLanding } from '@/lib/data/landing';
import { lastShop } from '@/lib/data/last-shop';
import { localSections, siteHref, withSiteHrefs } from '@/lib/data/links';
import { getListing } from '@/lib/data/listings';
import { getProduct, getReviews, getSizeChart } from '@/lib/data/products';
import { getSavedPage } from '@/lib/data/saved-pages';
import { getAccountNotes } from '@/lib/data/templates';
import { isTracking, searchOf } from '@/lib/utils/search';
import { themeOf } from '@/lib/utils/theme';

type Props = {
  params: Promise<{ path: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const productSlug = (path: string[]) =>
  path.length === 1 ? (decodeURIComponent(path[0]!).match(/^(.+)\.html$/)?.[1] ?? null) : null;
const listingPath = (path: string[]) => `/${path.map(decodeURIComponent).join('/')}/`;
const shopOfPath = (p: string) =>
  /(^|[/-])(men|mens)([/-]|$)|[-/]m\/$/.test(p) ? 'men' : /kids|children|playground/.test(p) ? 'kids' : 'women';
const STORY_KEYS = new Set(['cid', 'sid', 'slid', 'cur', 'order', 'return', 'case']);
const pageOf = (p: string | string[] | undefined) => (typeof p === 'string' && /^\d{1,4}$/.test(p) ? Number(p) : 1);

async function load({ params, searchParams }: Props) {
  const path = (await params).path;
  const slug = productSlug(path);
  if (slug) return { product: await getProduct(slug), listing: null, landing: null };
  const query = await searchParams;
  const search = searchOf(query);
  const storyGrid = (k: string) =>
    k === 'p' && getLanding(listingPath(path), false)?.blocks.some((b) => b.type === 'story-grid');
  if (Object.keys(query).every((k) => isTracking(k) || STORY_KEYS.has(k) || storyGrid(k))) {
    const written = await getWritten(listingPath(path));
    if (written) return { product: null, listing: null, landing: null, written };
    const landing = getLanding(listingPath(path), (await getDevice()).phone);
    if (landing) return { product: null, listing: null, landing, storyPages: Math.min(pageOf(query.p), 20) };
    const saved = getSavedPage(listingPath(path), (await getDevice()).phone);
    if (saved?.signedIn && !(await isSignedIn())) redirect(signInHref(saved.path));
    if (saved) return { product: null, listing: null, landing: null, saved };
  }
  const asked = new URLSearchParams([...search].filter(([k]) => k.startsWith('_') || !isTracking(k)));
  const listing = getListing(listingPath(path), pageOf(query.p), asked.toString());
  if (listing?.moved) redirect(listing.moved);
  if (listing && Object.keys(query).every((k) => !k.startsWith('_') && !STORY_KEYS.has(k))) {
    const asked = new URLSearchParams(search);
    asked.delete('p');
    const here = decodeURIComponent(`${listingPath(path)}${asked.size ? `?${asked}` : ''}`);
    if (here !== decodeURIComponent(listing.href))
      redirect(
        `${listing.href}${listing.page > 1 ? `${listing.href.includes('?') ? '&' : '?'}p=${listing.page}` : ''}`,
      );
  }
  return { product: null, listing, landing: null };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { product, listing, landing, saved, written } = await load(props);
  return {
    title:
      product?.title ??
      listing?.metaTitle ??
      landing?.title ??
      (written && `${written.kind === 'help-home' ? 'Help' : written.title} | Brand`) ??
      saved?.title ??
      NOT_FOUND_TITLE,
  };
}

export default async function SitePage(props: Props) {
  const { product, listing, landing, saved, storyPages, written } = await load(props);
  const theme = themeOf(`/${(await props.params).path.map(decodeURIComponent).join('/')}/`);
  if (saved?.signedIn) {
    const shop = await lastShop();
    return (
      <ShopShell
        header={<Header shop={shop} />}
        footer={saved.path === '/assistant/' ? null : <Footer />}
        appBanner={saved.appBanner ?? true}
        theme={theme}
      >
        {accountPage(saved.path, {
          notes: getAccountNotes(),
          products: getBagRows(shop).picked,
          name: firstNameOf(await getCustomer()),
        })}
        <RecommendationsInfo />
      </ShopShell>
    );
  }
  if (written) {
    return (
      <ShopShell header={<Header shop={await lastShop()} />} footer={<Footer />} appBanner={false} theme={theme}>
        <InfoPage view={written} path="" />
      </ShopShell>
    );
  }
  if (saved) {
    const view = saved.view;
    if (!view) notFound();
    const sections = localSections(saved.linkGroups);
    return (
      <ShopShell
        header={saved.header === false ? null : <Header shop={shopOfPath(saved.path)} />}
        footer={saved.footer === false ? null : <Footer />}
        appBanner={saved.appBanner ?? true}
        theme={theme}
      >
        <InfoPage view={withSiteHrefs(view)} path={listingPath((await props.params).path)} />
        {sections.length > 0 && <MoreLinks sections={sections} />}
      </ShopShell>
    );
  }
  if (landing) {
    const { phone } = await getDevice();
    const page = withSiteHrefs(landing);
    const linkGroups = page.linkGroups.map((s) => ({
      ...s,
      links: s.links.map((l) => ({ ...l, link: siteHref(l.link) })),
    }));
    return (
      <ShopShell header={<Header shop={shopOfPath(landing.path)} />} footer={<Footer />} appBanner theme={theme}>
        <LandingPage
          page={{ ...page, linkGroups }}
          phone={phone}
          shop={shopOfPath(landing.path)}
          storyPages={storyPages}
        />
      </ShopShell>
    );
  }
  if (product) {
    return (
      <ShopShell header={<Header shop={product.shop === 'men' ? 'men' : 'women'} />} footer={<Footer />} appBanner>
        <ProductPage
          product={product}
          chart={await getSizeChart(product)}
          reviews={await getReviews(product.slug)}
          brands={product.sizeRecommendation ? brandNames() : []}
        />
        {product.linkGroups.brands.length > 0 && <MoreLinks brands={product.linkGroups.brands} />}
        <RecommendationsInfo />
      </ShopShell>
    );
  }
  if (!listing) notFound();
  return <ListingRoute listing={listing} theme={theme} />;
}
