import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { vi } from 'vitest';

const SITE = 'https://www.brand.example';

type SampleProduct = {
  slug: string;
  name: string;
  brand: string;
  brandSlug: string;
  shop?: 'women' | 'men';
  category?: [name: string, path: string];
  colour?: string;
  sizes?: string[];
  price?: string;
  original?: string;
  flags?: { kind: string; label: string }[];
  material?: string;
};

function product({ shop = 'women', price = 'Br 1,000', sizes = ['S', 'M'], flags = [], ...p }: SampleProduct) {
  return {
    slug: p.slug,
    shop,
    name: p.name,
    brand: { name: p.brand, href: `${SITE}/${p.brandSlug}/` },
    category: p.category ? { name: p.category[0], href: SITE + p.category[1] } : null,
    colour: p.colour ?? null,
    flags,
    gallery: [{ type: 'image', image: `/images/${p.slug}.jpg`, thumb: '', alt: p.name }],
    price: { discount: null, current: price, original: p.original ?? null, from: null, label: null },
    sizes: sizes.map((label) => ({ sku: `${p.slug}-${label}`, label, available: label !== 'M', note: null })),
    accordions: p.material
      ? [{ id: 'a', title: 'A', groups: [{ label: null, rows: [{ label: 'Material', value: p.material }] }] }]
      : [],
  };
}

const DRESSES: [string, string] = ['Dresses', '/womens-clothing-dresses/'];
const PRODUCTS = [
  product({
    slug: 'alpha-works-linen-dress-black-aw121a001-q11',
    name: 'Linen dress - Summer dress - black',
    brand: 'Alpha Works',
    brandSlug: 'alpha-works',
    category: DRESSES,
    colour: 'Black',
    price: 'Br 900',
    original: 'Br 1,200',
    material: '100% linen',
  }),
  product({
    slug: 'alpha-works-cotton-dress-white-aw121a002-a11',
    name: 'Cotton dress - white',
    brand: 'Alpha Works',
    brandSlug: 'alpha-works',
    category: DRESSES,
    colour: 'White',
    price: 'Br 2,400',
    material: 'Cotton',
  }),
  product({
    slug: 'beta-running-shoe-blue-be121b003-k11',
    name: 'Running shoe - blue',
    brand: 'Beta',
    brandSlug: 'beta',
    category: ['Shoes', '/womens-shoes/'],
    colour: 'Navy',
    sizes: ['38', '39.5'],
    price: 'Br 3,000',
  }),
  product({
    slug: 'gamma-premium-bag-red-ga151c004-g11',
    name: 'Premium handbag - red',
    brand: 'Gamma',
    brandSlug: 'gamma',
    category: ['Bags', '/premium-womens-bags/'],
    colour: 'Red',
    sizes: ['One Size'],
    price: 'Br 9,000',
  }),
  product({
    slug: 'beta-cotton-shirt-green-be122d005-m11',
    name: 'Cotton shirt - green',
    brand: 'Beta',
    brandSlug: 'beta',
    shop: 'men',
    category: ['Shirts', '/mens-clothing-shirts/'],
    colour: 'Green',
    price: 'Br 1,500',
    original: 'Br 1,800',
    material: 'Cotton',
  }),
  product({
    slug: 'delta-sport-trainer-black-de112e006-q11',
    name: 'Trainer - black',
    brand: 'Delta Sport',
    brandSlug: 'delta-sport',
    shop: 'men',
    category: ['Trainers', '/mens-shoes-trainers/'],
    colour: 'Black',
    sizes: ['42', '43'],
    price: 'Br 4,100',
  }),
  product({
    slug: 'gamma-kids-pyjama-pink-ga123f007-j11',
    name: 'Kids pyjama - pink',
    brand: 'Gamma',
    brandSlug: 'gamma',
    category: ['Nightwear', '/kids-clothing-nightwear/'],
    colour: 'Pink',
    price: 'Br 700',
    flags: [{ kind: 'KIDS', label: 'Kids' }],
  }),
];

const option = (key: string, label = key) => ({ key: key.toUpperCase(), label, uriKey: key.toLowerCase() });
const discrete = (key: string, label: string, uriKey: string, options: object[]) => ({
  type: 'discrete',
  key,
  label,
  group: null,
  description: null,
  uriKey,
  options,
});
export const FACETS = [
  discrete('brands', 'Brand', 'brand', [
    option('alpha-works', 'Alpha Works'),
    option('beta', 'Beta'),
    option('gamma', 'Gamma'),
  ]),
  discrete('sizes', 'Size', 'size', [option('s', 'S'), option('38', '38'), option('39.5', '39.5')]),
  discrete('colors', 'Colour', 'color', [option('black', 'Black'), option('white', 'White'), option('red', 'Red')]),
  discrete('upper_materials', 'Material', 'upper_material', [option('linen', 'Linen'), option('cotton', 'Cotton')]),
  {
    type: 'range',
    key: 'prices',
    label: 'Price',
    group: null,
    description: null,
    min: 100,
    max: 10_000,
    fromKey: 'price_from',
    toKey: 'price_to',
    unit: 'Br',
  },
  { type: 'toggle', key: 'sales', label: 'Sale', group: null, description: null, uriKey: 'sale' },
];

const at = (name: string, sitePath: string) => ({ name, href: SITE + sitePath });
const WOMEN = at('Women', '/women/');
const links = (title: string) => [
  { title, more: null, links: [{ title: 'Beta', link: `${SITE}/womens-shoes/beta/`, text: 'Beta shoes' }] },
];
const listing = (sitePath: string, title: string, rest: object = {}) => ({
  path: sitePath,
  search: '',
  shop: 'women',
  metaTitle: `${title} | Brand`,
  title,
  heading: title,
  breadcrumbs: [WOMEN, at(title, sitePath)],
  back: WOMEN,
  chips: [],
  tree: null,
  quickFilters: [{ kind: 'brand-drawer', label: 'Brand' }],
  sideFilters: [{ id: 'brands', label: 'Brand' }],
  seo: null,
  linkGroups: links(`More like ${title}`),
  ...rest,
});
const shopTop = (shop: 'women' | 'men' | 'kids', name: string, search: string) =>
  listing(`/${shop}/`, name, {
    shop,
    search,
    breadcrumbs: [at(name, `/${shop}/${search}`)],
    tree: [
      { name: 'Clothing', href: `${SITE}/${shop === 'kids' ? 'kids' : `${shop}s`}-clothing/${search}` },
      { name: 'Shoes', href: `/${shop === 'kids' ? 'kids' : `${shop}s`}-shoes/${search}` },
    ],
  });

const LISTINGS = [
  listing('/womens-clothing/', 'Clothing', {
    facets: FACETS,
    tree: [
      {
        name: 'Clothing',
        current: true,
        children: [
          {
            name: 'Dresses',
            href: `${SITE}/womens-clothing-dresses/`,
            children: [at('Maxi', '/womens-maxi-dresses/')],
          },
          at('Jackets', '/womens-clothing-jackets/'),
        ],
      },
      at('Shoes', '/womens-shoes/'),
    ],
  }),
  listing('/womens-clothing-jackets/', 'Jackets', {
    tree: [
      {
        name: 'Clothing',
        href: `${SITE}/womens-clothing/`,
        children: [{ name: 'Jackets', current: true }, at('Coats', '/womens-clothing-coats/')],
      },
    ],
  }),
  listing('/womens-shoes/', 'Shoes', { search: '?q=running', facets: FACETS }),
  listing('/explore/beta-women/', 'Beta'),
  listing('/explore/delta-men/', 'Delta', { shop: 'men' }),
  listing('/mens-sale/', 'Sale', { shop: 'men', breadcrumbs: [at('Men', '/men/'), at('Sale', '/mens-sale/')] }),
  shopTop('women', 'Women', '?price_to=10350'),
  shopTop('men', 'Men', '?price_to=10350'),
  shopTop('kids', 'Kids', '?order=activation_date'),
];

const MENU = {
  'women-home': [
    {
      name: 'SHOES',
      href: `${SITE}/womens-shoes/`,
      columns: [
        {
          links: [
            at('All', '/womens-shoes/'),
            at('Boots', '/womens-shoes-boots/'),
            at('Beta', '/womens-shoes/beta/'),
            at('With a query', '/womens-shoes/?sale=true'),
          ],
        },
        {},
      ],
    },
    { name: 'Accessories', href: `${SITE}/accessories-womens/`, columns: [{ links: [at('Bags', '/womens-bags/')] }] },
    { name: 'Stories', href: `${SITE}/stories/`, columns: [{ links: [at('Hats', '/womens-hats/')] }] },
  ],
  'men-home': [
    {
      name: 'Shoes',
      href: '',
      columns: [{ links: [at('Discover all', '/mens-shoes/'), at('Boots', '/mens-boots/')] }],
    },
  ],
  general: [{ name: 'Help', href: '/faq/', columns: [] }],
};
const MENU_PAGES = {
  '/womens-linen/': {
    shop: 'women',
    metaTitle: 'Linen | Brand',
    title: 'Linen',
    heading: 'Linen',
    breadcrumbs: [
      ['Women', '/women/'],
      ['Linen', '/womens-linen/'],
    ],
  },
};

const card = (code: string, brand: string, name: string) => ({
  sku: code.toUpperCase(),
  href: `${SITE}/${name.toLowerCase().replace(/\W+/g, '-')}-${code}.html`,
  brand,
  name,
  image: { alt: name, small: `/images/${code}.jpg` },
  flags: [],
  price: [
    { text: 'Br 1,100', sale: true, strike: false },
    { text: 'Br 1,300', sale: false, strike: true },
  ],
  benefit: null,
});
const COLLECTIONS = [
  {
    id: 'savedOne',
    path: '/collections/savedOne/',
    header: { title: 'Saved one', subtitle: null, description: null, image: null },
    filters: ['Sort by'],
    facets: FACETS,
    linkGroups: links('Collections'),
    shop: 'women',
    theme: { words: ['linen'], cats: ['Shoes'], minPrice: 8000 },
    picks: ['alpha-works-cotton-dress-white-aw121a002-a11'],
  },
  {
    id: 'giftCards',
    path: '/collections/giftCards/',
    header: null,
    filters: [],
    products: [card('gi111g001-a11', 'Brand', 'Gift card')],
  },
];
const HOME_WOMEN = {
  tiles: [
    { href: `${SITE}/collections/plainTile/`, name: 'Dresses to love', src: '/images/tile.jpg' },
    { href: '/collections/noTitle/' },
    {
      href: '/collections/withCards/?x=1',
      title: 'With cards',
      subtitle: 'Sub',
      lowLogo: true,
      brand: 'Beta',
      image: { wide: '/w.jpg', narrow: '/n.jpg', alt: 'Wide' },
      products: [card('be121b003-k11', 'Beta', 'Running shoe'), card('zz999z999-z99', 'Beta', 'Old shoe - Grey')],
    },
    { nested: [{ href: '/collections/withCards/', title: 'A weaker card' }, { href: '/boards/homeBoard/' }] },
    { href: '/boards/homeBoard/', title: 'Board of dresses' },
    { href: '/boards/homeBoard/', title: 'A later title' },
  ],
};
const EXPLORE = {
  name: 'Beta',
  rows: [
    {
      banner: { id: 'ern:collection:cnc:fromExplore', title: 'From explore' },
      products: [card('be121b003-k11', 'Beta', 'Running shoe')],
    },
    {
      banner: { href: '/collections/withCards/', title: 'Not taken' },
      products: [card('aa111a111-a11', 'Beta', 'Sock')],
    },
    { banner: { href: '/collections/noProducts/', title: 'No products' } },
    {},
  ],
};
const board = {
  id: 'savedBoard',
  path: '/boards/savedBoard/',
  title: 'Saved trainers',
  description: null,
  owner: { name: 'Sample', avatar: null, href: null },
  updated: null,
  filters: ['Offers'],
};
const PERSON = '00000000-0000-4000-8000-000000000001';

const FILES: Record<string, unknown> = {
  ...Object.fromEntries(PRODUCTS.map((p) => [`products/${p.slug}`, p])),
  ...Object.fromEntries(LISTINGS.map((l, i) => [`listings/${i}`, l])),
  ...Object.fromEntries(COLLECTIONS.map((c) => [`collections/${c.id}`, c])),
  'boards/savedBoard': board,
  'home/women': HOME_WOMEN,
  'home/men': { tiles: [{ href: '/boards/menBoard/' }, { href: '/collections/menTile/', title: 'Cotton for men' }] },
  'navigation/extra': { a: { href: `${SITE}/womens-linen/_black/` }, b: `${SITE}/womens-knits/?gender=4&amp;p=2` },
  'landing/new-in': { path: '/new-in-women/', tiles: [] },
  'explore/beta': EXPLORE,
  'explore/beta.phone': EXPLORE,
  'pages/brand-story': { path: '/p/brand-story/', title: 'Our story' },
  'pages/help': { path: '/faq/Returns/how.html/', title: 'How' },
  'pages/voucher': { path: '/giftvouchers/happy-day.html', title: 'Happy day' },
  'pages/story': { path: '/stories/00000000000000aa/', title: 'A story' },
  'releases/index': { release0001: 'A release' },
  'looks/outfits/outfit-one': {},
  'looks/videos/video-one': {},
  [`creators/${PERSON}`]: {},
  [`closets/${PERSON}`]: {},
};

const GONE = { removed: [], moved: { '/old-page/': '/womens-shoes/', '/old-product.html': '/p/brand-story/' } };

export function useSampleShop(): { person: string; remove: () => void } {
  const root = mkdtempSync(path.join(tmpdir(), 'sample-shop-'));
  for (const [name, content] of Object.entries(FILES)) {
    const file = path.join(root, 'content', `${name}.json`);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(content));
  }
  vi.resetModules();
  vi.stubEnv('SEED_DIR', root);
  vi.spyOn(process, 'cwd').mockReturnValue(root);
  vi.doMock('@/seed/navigation/categories.json', () => ({ default: MENU }));
  vi.doMock('@/seed/navigation/listing-pages.json', () => ({ default: MENU_PAGES }));
  vi.doMock('@/seed/gone.json', () => ({ default: GONE }));
  return { person: PERSON, remove: () => rmSync(root, { recursive: true, force: true }) };
}
