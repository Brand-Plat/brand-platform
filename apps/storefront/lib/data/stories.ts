import 'server-only';

import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { cache } from 'react';
import type { Product } from '@/components/home/types';
import { seedPath } from '@/lib/data/seed';
import { storyHref } from '@/lib/data/stand-ins';
import storyIndex from '@/seed/stories/index.json';

type StoryPicture = { src: string; alt: string };
export type StoryProduct = Pick<Product, 'href' | 'brand' | 'name' | 'price'> & {
  image: StoryPicture;
  soldOut?: true;
};

type Media = { picture?: StoryPicture; video?: { width: number; height: number; stream?: string } };
type Words = { title?: string; subtitle?: string };
type StoryLink = { label: string; href: string };

/**
 * One slide of a story.
 * cover: the opening one, large words and a way to the full story over the picture.
 * card: a picture with a longer text under it.
 * caption: the same, with no way on.
 * products: the picture with what's in it, as a row to swipe through.
 * shelf: products only. plain: only the picture. empty: nothing.
 */
export type StorySlide = { id?: string } & (
  | ({ layout: 'cover'; link: StoryLink; sponsored?: true } & Media & Words)
  | ({ layout: 'card'; text?: string; link?: StoryLink } & Media & Words)
  | ({ layout: 'caption'; text?: string } & Media & Words)
  | ({ layout: 'products'; title: string; products: StoryProduct[] } & Media)
  | { layout: 'shelf'; products: StoryProduct[] }
  | ({ layout: 'plain' } & Media)
  | { layout: 'empty' }
);
export type StoryData = { id: string; title: string; slides: StorySlide[] };

const ID = /^[A-Za-z0-9]{10,30}$/;

function withLocalLinks(slide: StorySlide): StorySlide {
  if ('products' in slide)
    return { ...slide, products: slide.products.map((product) => ({ ...product, href: storyHref(product.href) })) };
  if ('link' in slide && slide.link) return { ...slide, link: { ...slide.link, href: storyHref(slide.link.href) } };
  return slide;
}

const hasSomething = (slide: StorySlide) =>
  slide.layout !== 'empty' && (slide.layout !== 'plain' || !!slide.picture || !!slide.video?.stream);

async function readStory(id: string): Promise<StoryData | null> {
  const file = seedPath('stories', `${id}.json`);
  if (!ID.test(id) || !existsSync(file)) return null;
  const story = JSON.parse(await readFile(file, 'utf8')) as StoryData;
  return { ...story, slides: story.slides.filter(hasSomething).map(withLocalLinks) };
}

/** readStory, read once per request (React cache). */
export const getStory = cache(readStory);

/** The ids of the saved stories (seed/content/stories/index.json), sorted: what a story card can open. */
export const getStoryIds = cache((): string[] => Object.keys(storyIndex).sort());

/** What a story card shows: the story's title and its first picture. */
export type StoryCover = { id: string; title: string; carousel: string; image: { src: string; alt: string } };

const pictureOf = (slide: StorySlide) =>
  ('picture' in slide && slide.picture) || ('products' in slide && slide.products[0]?.image) || undefined;

async function readCovers(skip: string[], count: number): Promise<StoryCover[]> {
  const out: StoryCover[] = [];
  const index = storyIndex as Record<string, { title: string; carousel?: string }>;
  for (const id of Object.keys(index)) {
    if (out.length >= count) break;
    if (skip.includes(id)) continue;
    const story = await getStory(id);
    const image = story?.slides.map(pictureOf).find(Boolean);
    if (!story || !image) continue;
    out.push({ id, title: story.title, carousel: index[id]!.carousel ?? '', image });
  }
  return out;
}

/** Up to `count` saved stories for more story cards, leaving out those in `skip`. */
export const getStoryCovers = cache(readCovers);
