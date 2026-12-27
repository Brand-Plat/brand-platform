import 'server-only';
import type { Answer } from '@repo/api-client';
import { formatMoney } from '@repo/contracts/money';
import { apiForAll } from '@/lib/auth/api';
import { namesIn, seedPath } from '@/lib/data/seed';

type Snapshot = Answer<'getCatalogueSnapshot'>['items'][number];
type Variant = Answer<'getVariantBySlug'>;
/** A product made in the back office, which has no saved page of its own. */
export type NewProduct = { variant: Variant; product: Answer<'getProduct'> };
type State = {
  items: Map<string, Snapshot>;
  slugs: Map<string, string>;
  added: Map<string, NewProduct>;
  categories: Map<string, string>;
  version: string;
  timer: NodeJS.Timeout | null;
};

const EVERY_MS = 5000;
const KEY = Symbol.for('storefront.live.v2');
const store = globalThis as unknown as Record<symbol, State | undefined>;
const state: State = store[KEY] ?? {
  items: new Map(),
  slugs: new Map(),
  added: new Map(),
  categories: new Map(),
  version: '',
  timer: null,
};
store[KEY] = state;

const savedSlugs = () => new Set(namesIn(seedPath('products')).map((f) => f.replace(/\.json$/, '')));

async function readAdded(items: Snapshot[]): Promise<Map<string, NewProduct>> {
  const saved = savedSlugs();
  const mine = items.filter((i) => i.status === 'ACTIVE' && !saved.has(i.slug)).slice(0, 200);
  const found = await Promise.all(
    mine.map(async ({ slug }) => {
      const variant = await apiForAll('getVariantBySlug', { params: { slug } });
      return [
        slug,
        { variant, product: await apiForAll('getProduct', { params: { productId: variant.productId } }) },
      ] as const;
    }),
  );
  return new Map(found);
}

async function refresh(): Promise<void> {
  try {
    const { version, items } = await apiForAll('getCatalogueSnapshot');
    if (version === state.version) return;
    state.added = await readAdded(items);
    if (state.added.size)
      state.categories = new Map((await apiForAll('listCategories')).items.map((c) => [c.categoryId, c.name]));
    state.items = new Map(items.map((i) => [i.slug, i]));
    state.slugs = new Map(items.map((i) => [i.variantId, i.slug]));
    state.version = version;
  } catch {}
}

/** Asks now, and from then on every few seconds. Called once, when the server starts. */
export async function startLive(): Promise<void> {
  if (state.timer) return;
  state.timer = setInterval(refresh, EVERY_MS);
  state.timer.unref();
  await refresh();
}

/** Changes whenever a price, the stock or what is on sale does. */
export const liveVersion = () => state.version;
export const liveItem = (slug: string) => state.items.get(slug);
/** The address a colour of a product has in the shop, by the API's id. */
export const slugOf = (variantId: string) => state.slugs.get(variantId) ?? null;
export const addedProducts = () => [...state.added.values()];
export const categoryName = (id: string) => state.categories.get(id) ?? '';
export const addedProduct = (slug: string) => state.added.get(slug) ?? null;
/** Not for sale any more: taken off, hidden or still being prepared. */
export const isOffSale = (slug: string) => (state.items.get(slug)?.status ?? 'ACTIVE') !== 'ACTIVE';

const digits = (text: string) => text.replace(/[^0-9]/g, '');
const same = (text: string | null | undefined, money: Snapshot['compareAt']) =>
  digits(text ?? '') === (money ? String(money.amountMinor / 100) : '');
/** "-20%", or null without an old price. */
export function discountOf({ price, compareAt }: Pick<Snapshot, 'price' | 'compareAt'>): string | null {
  return compareAt && compareAt.amountMinor > price.amountMinor
    ? `-${Math.round((1 - price.amountMinor / compareAt.amountMinor) * 100)}%`
    : null;
}

type Part = { text: string; sale?: boolean; strike?: boolean };
type Flag = { label: string; kind?: string; tone?: string; soldOut?: true };
const DISCOUNT = /^(up to )?-\d+%$/;
const PRODUCT = /^(?:https?:\/\/[^/]+)?\/([a-z0-9_-]+)\.html(?:[?#]|$)/;

function liveParts(parts: Part[], live: Snapshot): Part[] {
  const now = parts.find((p) => !p.strike && digits(p.text));
  const before = parts.find((p) => p.strike);
  if (!now || (same(now.text, live.price) && (!before || same(before.text, live.compareAt)))) return parts;
  const sale = Boolean(live.compareAt);
  return [
    { ...now, text: formatMoney(live.price), ...('sale' in now && { sale }) },
    ...(live.compareAt
      ? [
          {
            ...(before ?? now),
            text: ` ${formatMoney(live.compareAt)}`,
            ...('sale' in now && { sale: false, strike: true }),
          },
        ]
      : []),
  ];
}

/** A product's tags with today's discount, and "Sold out" once it is. */
export function liveFlags<F extends Flag>(flags: F[], live: Snapshot, repriced: boolean): F[] {
  const discount = discountOf(live);
  const tone = flags.some((f) => 'tone' in f);
  let out = flags;
  if (repriced)
    out = [
      ...flags.filter((f) => !DISCOUNT.test(f.label)),
      ...(discount ? [{ ...(tone ? { tone: 'deal' } : { kind: 'DEAL' }), label: discount } as F] : []),
    ];
  if (!live.available && !out.some((f) => f.label === 'Sold out'))
    out = [
      { ...(tone ? { tone: 'neutral', soldOut: true } : { kind: 'OTHER' }), label: 'Sold out' } as F,
      ...out.filter((f) => !DISCOUNT.test(f.label)),
    ];
  return out;
}

type Card = {
  href: string;
  price?: Part[] | { current: string; original?: string | null; sale?: boolean };
  flags?: Flag[];
};

function liveCard(card: Card, live: Snapshot): Card {
  const { price } = card;
  if (!price) return card;
  if (Array.isArray(price)) {
    const parts = liveParts(price, live);
    return { ...card, price: parts, ...(card.flags && { flags: liveFlags(card.flags, live, parts !== price) }) };
  }
  if (same(price.current, live.price)) return card;
  return {
    ...card,
    price: {
      current: formatMoney(live.price),
      ...(live.compareAt && { original: formatMoney(live.compareAt), sale: true }),
    },
  };
}

const DROPPED = Symbol('off sale');
function overlay(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(overlay).filter((v) => v !== DROPPED);
  if (!value || typeof value !== 'object') return value;
  const slug =
    'price' in value && 'href' in value && typeof value.href === 'string' ? value.href.match(PRODUCT)?.[1] : undefined;
  if (slug && isOffSale(slug)) return DROPPED;
  const live = slug ? state.items.get(slug) : undefined;
  const card = live ? liveCard(value as Card, live) : value;
  return Object.fromEntries(
    Object.entries(card)
      .map(([k, v]) => [k, overlay(v)])
      .filter(([, v]) => v !== DROPPED),
  );
}

let laid = { version: '', done: new WeakMap<object, unknown>() };

/** A page's content with every product card at today's price, and the ones no longer on sale left out. Worked out once per change. */
export function withLive<T extends object>(data: T): T {
  if (!state.version) return data;
  if (laid.version !== state.version) laid = { version: state.version, done: new WeakMap() };
  const known = laid.done.get(data) as T | undefined;
  if (known) return known;
  const out = overlay(data) as T;
  laid.done.set(data, out);
  return out;
}
