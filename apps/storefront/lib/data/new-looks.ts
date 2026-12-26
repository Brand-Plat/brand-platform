import 'server-only';
import type { Answer } from '@repo/api-client';
import { cache } from 'react';
import type { CreatorPost, CreatorProfile } from '@/components/creator/types';
import type { Look, LookProduct } from '@/components/look/types';
import { apiForAll } from '@/lib/auth/api';
import { toCard } from '@/lib/data/collections';
import { allProducts, type Summary } from '@/lib/data/listings';
import { slugOf } from '@/lib/data/live';

type ApiLook = Answer<'getLook'>;
type Handle = string;

const maybe = <T>(answer: Promise<T>): Promise<T | null> => answer.catch(() => null);

function productsOf(variantIds: string[]): Summary[] {
  const all = new Map(allProducts().map((p) => [p.slug, p]));
  return variantIds.flatMap((id) => all.get(slugOf(id) ?? '') ?? []);
}

const inLook = (p: Summary): LookProduct => {
  const before = p.price.find((x) => x.strike)?.text.trim();
  return {
    href: p.href,
    image: p.image?.src ?? null,
    alt: p.image?.alt ?? p.name,
    brand: p.brand,
    name: p.name,
    price: {
      current: p.price.find((x) => !x.strike && !x.from)?.text,
      ...(before && { sale: true, original: before }),
    },
    flags: p.flags.map((f) => ({ tone: f.kind === 'DEAL' ? 'deal' : 'neutral', text: f.label })),
    benefit: null,
  };
};

const creatorById = cache(
  async (creatorId: string) =>
    (await maybe(apiForAll('listCreators', { query: { limit: 100 } })))?.items.find((c) => c.creatorId === creatorId) ??
    null,
);
const looksOf = cache(
  async (handle: Handle) =>
    (await maybe(apiForAll('listCreatorLooks', { params: { handle }, query: { limit: 50 } })))?.items ?? [],
);

const lookById = cache((lookId: string) => maybe(apiForAll('getLook', { params: { lookId } })));

const photosOf = (look: ApiLook) => [...look.assets].sort((a, b) => a.position - b.position).map((a) => a.url);

/** Looks as cards: the ones customers can see now. */
export async function lookCards(lookIds: string[]) {
  const looks = await Promise.all(lookIds.slice(0, 24).map(lookById));
  return looks.flatMap((look) => {
    const image = look && photosOf(look)[0];
    return look && image ? [{ href: `/outfits/${look.lookId}`, title: look.title, image }] : [];
  });
}

/** An outfit page for a look from the back office. */
export async function getNewLook(lookId: string): Promise<Look | null> {
  const look = await lookById(lookId);
  if (!look) return null;
  const creator = await creatorById(look.creatorId);
  if (!creator) return null;
  const products = productsOf(look.items.map((i) => i.variantId));
  const ref = {
    id: creator.creatorId,
    name: creator.displayName,
    href: `/creator/${creator.handle}`,
    avatar: creator.avatarUrl,
  };
  const more = (await looksOf(creator.handle)).filter((l) => l.lookId !== lookId && l.coverImageUrl).slice(0, 12);
  return {
    kind: 'outfit',
    id: lookId,
    shop: products[0]?.shop ?? 'women',
    creator: ref,
    gallery: photosOf(look).map((image) => ({ type: 'image', image, thumb: image, alt: look.title })),
    products: products.map(inLook),
    carousels: more.length
      ? [
          {
            title: `More looks from ${creator.displayName}`,
            outfits: more.map((l) => ({
              href: `/outfits/${l.lookId}`,
              label: `Steal the look, ${l.title}`,
              alt: l.title,
              items: null,
              image: l.coverImageUrl,
              creator: ref,
            })),
          },
        ]
      : [],
  };
}

/** A creator's looks from the back office, newest first, without the ones their saved page already has. */
export const newPosts = (handle: Handle) => postsOf(handle, (cover) => !cover.startsWith('/images/looks/'));

async function postsOf(handle: Handle, wanted: (cover: string) => boolean): Promise<CreatorPost[]> {
  const fresh = (await looksOf(handle)).filter((l) => l.coverImageUrl && wanted(l.coverImageUrl));
  const looks = await Promise.all(fresh.map((l) => lookById(l.lookId)));
  return looks.flatMap((look) =>
    look
      ? [
          {
            type: 'outfit' as const,
            id: look.lookId,
            href: `/outfits/${look.lookId}`,
            alt: look.title,
            label: `Steal the look, ${look.title}`,
            image: photosOf(look)[0] ?? '',
            items: look.items.length,
          },
        ]
      : [],
  );
}

/** The profile of a creator who has no saved page. */
export async function getNewCreator(handle: Handle): Promise<CreatorProfile | null> {
  const creator = await maybe(apiForAll('getCreator', { params: { handle } }));
  if (!creator) return null;
  const [posts, closet] = await Promise.all([
    postsOf(handle, () => true),
    maybe(apiForAll('listCreatorCloset', { params: { handle }, query: { limit: 50 } })),
  ]);
  const products = productsOf(closet?.items.map((i) => i.variantId) ?? []);
  const cards = products.map(toCard);
  const shop = products[0]?.shop ?? 'women';
  return {
    id: creator.creatorId,
    name: creator.displayName,
    shop,
    meta: { title: `${creator.displayName} | Brand`, description: creator.bio ?? '' },
    postsLabel: posts.length ? `${posts.length} ${posts.length === 1 ? 'Post' : 'Posts'}` : null,
    counts: { followers: creator.followerCount, favourites: creator.favouriteCount },
    bio: creator.bio,
    colors: { background: '', follow: '', text: '' },
    avatar: creator.avatarUrl ?? '',
    hero: posts[0]?.type === 'outfit' ? { image: posts[0].image, alt: posts[0].alt, phone: null } : null,
    posts,
    feed: [{ kind: 'posts', from: 0, to: posts.length }, ...(cards.length ? [{ kind: 'closet' as const }] : [])],
    closet: cards.length ? { title: 'Raid my closet', fullHref: null, initial: cards, all: cards } : null,
    suggested: [],
    divider: null,
    getTheLookHref: shop === 'men' ? '/get-the-look-men' : '/get-the-look-women',
  };
}
