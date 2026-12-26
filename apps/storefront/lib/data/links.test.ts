import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { useSampleShop } from './testing/sample-shop';

const SITE = 'https://www.brand.example';

let shop: ReturnType<typeof useSampleShop>;
let siteHref: (href: string) => string;
beforeAll(async () => {
  shop = useSampleShop();
  ({ siteHref } = await import('./links'));
});
afterAll(() => shop.remove());

describe('siteHref, for an address we have', () => {
  it.each([
    ['mailto:someone@shop.example', 'mailto:someone@shop.example'],
    ['http://', 'http://'],
    ['https://other.example/x', 'https://other.example/x'],
    ['http://brand.example/women/', '/women-home'],
    [`/${SITE}/womens-shoes/?a=1`, '/womens-shoes/?a=1'],
    ['/womens-shoes//beta', '/womens-shoes/beta/'],
  ])('reads the address %s as %s', (href, expected) => {
    expect(siteHref(href)).toBe(expected);
  });

  it.each([
    ['/old-page', '/womens-shoes/'],
    ['/wishlist/?a=1', '/myprofile/?a=1'],
    ['/?_campaign=1', '/women-home'],
    ['/?a=1', `${SITE}/?a=1`],
    ['/women-home?a=1', '/women-home'],
    ['/get-the-look-men/?a=1', '/get-the-look-men?a=1'],
    ['/login/?next=1', '/login?next=1'],
    ['/cart?x=1', '/cart/'],
    ['/myaccount/orders/', '/myaccount/orders'],
    ['/faq#delivery', '/faq/#delivery'],
  ])('sends the fixed page %s to %s', (href, expected) => {
    expect(siteHref(href)).toBe(expected);
  });

  it.each([
    ['/new-in-women?_campaign=1', '/new-in-women/'],
    ['/womens-shoes/__size-38', '/womens-shoes/__size-38/'],
    ['/womens-knits/_red?gender=4', '/womens-knits/_red/?gender=4'],
    ['/collections/savedOne/?order=price', '/collections/savedOne/?order=price'],
    ['/boards/homeBoard', '/boards/homeBoard/'],
    ['/releases/release0001', '/releases/release0001/'],
    ['/explore/beta', '/explore/beta/'],
    ['/outfits/outfit-one/', '/outfits/outfit-one'],
  ])('opens the saved content at %s as %s', (href, expected) => {
    expect(siteHref(href)).toBe(expected);
  });
});

describe('siteHref, for an address we do not have', () => {
  it.each([
    ['/reco-catalog/none/x', /^\/reco-catalog\/[A-Z0-9]{9}-[A-Z0-9]{3}\/$/],
    ['/reco-catalog/be121b003-k11/x', /^\/reco-catalog\/BE121B003-K11\/$/],
    ['/explore/beta-men/', /^\/explore\/beta\/$/],
    ['/stories/00000000000000bb/', /^\/stories\/00000000000000aa\/$/],
    ['/releases/other00001/', /^\/releases\/release0001\/$/],
    ['/outfits/none', /^\/outfits\/outfit-one$/],
    ['/giftvouchers/none.html', /^\/giftvouchers\/happy-day\.html$/],
    ['/your-boards/none/', /^\/boards\/savedBoard\/$/],
    ['/collections/none/', /^\/collections\/(savedOne|giftCards)\/$/],
    ['/unsaved-product.html', /^\/[\w-]+-[a-z0-9]{9}-[a-z0-9]{3}\.html$/],
    ['/unknown/deep/path/', /^https:\/\/www\.brand\.example\/unknown\/deep\/path\/$/],
  ])('puts saved content in place of the missing %s', (href, expected) => {
    expect(siteHref(href)).toMatch(expected);
  });

  it('puts another creator in place of one that is missing', () => {
    expect(siteHref(`/creator/${shop.person.replace(/1$/, '2')}/`)).toBe(`/creator/${shop.person}`);
  });
});
