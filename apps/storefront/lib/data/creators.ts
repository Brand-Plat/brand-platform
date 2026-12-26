import 'server-only';

import { readdir, readFile } from 'node:fs/promises';
import { cache } from 'react';
import type { CreatorPost, CreatorProfile } from '@/components/creator/types';
import { apiForAll } from '@/lib/auth/api';
import { closetFilters, getCloset } from '@/lib/data/closets';
import { withLive } from '@/lib/data/live';
import { getNewCreator, newPosts } from '@/lib/data/new-looks';
import { seedPath } from '@/lib/data/seed';

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const readProfile = cache(async (id: string): Promise<CreatorProfile | null> => {
  if (!ID.test(id)) return null;
  try {
    return withLive(JSON.parse(await readFile(seedPath('creators', `${id}.json`), 'utf8')) as CreatorProfile);
  } catch {
    return null;
  }
});

function opening(bio: string | null | undefined, room = 100): string | null {
  const sentences = bio?.trim().match(/[^.!?]+(?:[.!?]+|$)/g) ?? [];
  let text = '';
  for (const sentence of sentences) {
    if (text && (text + sentence).trim().length > room) break;
    text += sentence;
  }
  return text.trim() || null;
}

/** A creator as the home pages introduce them: who they are, and a photo sharp enough to be shown large. */
export async function getCreatorIntro(id: string) {
  const profile = await readProfile(id);
  if (!profile) return null;
  return {
    id,
    name: profile.name,
    href: `/creator/${id}`,
    bio: opening(profile.bio),
    counts: await countsOf(handleOf(profile.name)),
    postsLabel: profile.postsLabel,
    avatar: profile.avatar,
    photo: profile.hero?.phone?.image ?? profile.hero?.image ?? profile.avatar,
  };
}

/** Pictures of what a creator has in their closet, each product once. */
export async function getClosetPictures(id: string, count: number): Promise<string[]> {
  const closet = await getCloset(id);
  const pictures =
    closet?.pages.flatMap((page) => page.products.map((product) => product.image?.medium || product.image?.small)) ??
    [];
  return [...new Set(pictures.filter((src): src is string => !!src))].slice(0, count);
}

const HANDLE = /^[a-z0-9._]{3,30}$/;
const handleOf = (name: string) => name.toLowerCase().replace(/[^a-z0-9._]/g, '');

const savedByHandle = cache(async () => {
  const files = await readdir(seedPath('creators')).catch(() => []);
  const saved = await Promise.all(files.filter((f) => f.endsWith('.json')).map((f) => readProfile(f.slice(0, -5))));
  return new Map(saved.flatMap((p) => (p ? [[handleOf(p.name), p.id] as const] : [])));
});

function withNew(profile: CreatorProfile, posts: CreatorPost[]): CreatorProfile {
  if (!posts.length) return profile;
  const later = (n: number) => n + posts.length;
  return {
    ...profile,
    posts: [...posts, ...profile.posts],
    feed: profile.feed.map((part, i) =>
      part.kind === 'posts' ? { ...part, from: i === 0 ? 0 : later(part.from), to: later(part.to) } : part,
    ),
  };
}

const countsOf = (handle: string) =>
  apiForAll('getCreator', { params: { handle } }).then(
    ({ followerCount, favouriteCount }) => ({ followers: followerCount, favourites: favouriteCount }),
    () => null,
  );

export const getCreator = cache(async (address: string): Promise<CreatorProfile | null> => {
  const id = (await savedByHandle()).get(address) ?? address;
  const saved = await readProfile(id);
  if (!saved) return HANDLE.test(id) ? getNewCreator(id) : null;
  const handle = handleOf(saved.name);
  const [posts, counts] = await Promise.all([newPosts(handle), countsOf(handle)]);
  const profile = { ...withNew(saved, posts), counts };
  const closet = await getCloset(id);
  if (!closet || !profile.closet) return profile;
  return {
    ...profile,
    closet: {
      ...profile.closet,
      fullHref: `/creator/${id}/items/?collection=${closet.collection}`,
      ...(await closetFilters(closet)),
    },
  };
});
