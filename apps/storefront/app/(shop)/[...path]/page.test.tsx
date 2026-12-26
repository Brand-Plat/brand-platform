import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { ReactElement, ReactNode } from 'react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('next/headers', () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined, has: () => false, getAll: () => [], toString: () => '' }),
}));

const LISTING = {
  path: '/plain-shirts/',
  search: '',
  shop: 'women',
  metaTitle: 'Shirts online',
  title: 'Shirts',
  heading: 'Shirts',
  breadcrumbs: [],
  back: null,
  chips: [],
  tree: null,
  quickFilters: [],
  sideFilters: [],
  seo: null,
  linkGroups: [],
};
const LANDING = { path: '/spring-stories/', title: 'Spring stories', blocks: [{ type: 'story-grid' }], linkGroups: [] };
const OPEN = { path: '/size-help/', title: 'Size help', view: { kind: 'text' }, linkGroups: [] };
const SIGNED_IN_PAGE = { path: '/private-page/', title: 'Private page', signedIn: true, linkGroups: [] };

type Shown = ReactElement<Record<string, unknown> & { children?: unknown }, () => ReactNode>;

let seed: string;
let page: typeof import('./page');
beforeAll(async () => {
  seed = mkdtempSync(path.join(tmpdir(), 'shop-page-'));
  const save = (folder: string, content: object) => {
    mkdirSync(path.join(seed, 'content', folder), { recursive: true });
    writeFileSync(path.join(seed, 'content', folder, 'one.json'), JSON.stringify(content));
  };
  save('listings', LISTING);
  save('landing', LANDING);
  save('pages', OPEN);
  mkdirSync(path.join(seed, 'content', 'products'));
  writeFileSync(path.join(seed, 'content', 'pages', 'two.json'), JSON.stringify(SIGNED_IN_PAGE));
  vi.stubEnv('SEED_DIR', seed);
  vi.stubGlobal('fetch', async () => new Response('{}', { status: 401 }));
  page = await import('./page');
}, 60_000);
afterAll(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  rmSync(seed, { recursive: true, force: true });
});
const props = (address: string, query = '') => ({
  params: Promise.resolve({ path: address.split('/').filter(Boolean) }),
  searchParams: Promise.resolve(Object.fromEntries(new URLSearchParams(query))),
});
const open = async (address: string, query?: string) => (await page.default(props(address, query))) as Shown;
const titleOf = async (address: string, query?: string) => (await page.generateMetadata(props(address, query))).title;
const inside = (shown: Shown) => [shown.props.children].flat() as Shown[];

describe('a listing’s address', () => {
  it('shows a listing at its own address', async () => {
    expect((await open('/plain-shirts/')).props.listing).toMatchObject({ title: 'Shirts', page: 1 });
  });

  it.each([
    ['utm_source=mail', '/plain-shirts/'],
    ['utm_source=mail&p=1', '/plain-shirts/'],
    ['utm_source=mail&foo=1', '/plain-shirts/?foo=1'],
  ])('sends %s to %s', async (query, plain) => {
    await expect(open('/plain-shirts/', query)).rejects.toMatchObject({
      digest: expect.stringContaining(`;${plain};`),
    });
  });

  it.each(['foo=1', 'utm_source=mail&_rsc=1', 'cid=7', 'utm_source=mail&sid=7&foo=1'])(
    'keeps the address with %s',
    async (query) => {
      expect((await open('/plain-shirts/', query)).props.listing).toMatchObject({ title: 'Shirts' });
    },
  );
});

describe('the other addresses of the shop', () => {
  it.each([
    ['/plain-shirts/', 'Shirts online'],
    ['/spring-stories/', 'Spring stories'],
    ['/size-help/', 'Size help'],
  ])('%s is titled %s', async (address, title) => {
    expect(await titleOf(address)).toBe(title);
  });

  it.each([
    ['/nowhere/', ''],
    ['/nothing.html', ''],
    ['/plain-shirts/', 'p=2'],
    ['/spring-stories/', 'colour=blue'],
  ])('has no page at %s with %s', async (address, query) => {
    await expect(open(address, query)).rejects.toMatchObject({ digest: 'NEXT_HTTP_ERROR_FALLBACK;404' });
  });

  it('shows as many pages of stories as asked, to a most of 20', async () => {
    const [landing] = inside(await open('/spring-stories/', 'p=99'));
    expect(landing?.type.name).toBe('LandingPage');
    expect(landing?.props).toMatchObject({ storyPages: 20, shop: 'women', phone: false });
  });

  it('shows a saved page', async () => {
    const [info] = inside(await open('/size-help/', 'utm_source=mail'));
    expect(info?.type.name).toBe('InfoPage');
    expect(info?.props.path).toBe('/size-help/');
  });

  it('asks a guest to sign in for an account page', async () => {
    await expect(open('/private-page/')).rejects.toMatchObject({
      digest: expect.stringContaining('/login?target=%2Fprivate-page%2F'),
    });
  });
});
