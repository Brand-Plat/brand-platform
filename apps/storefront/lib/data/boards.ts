import 'server-only';

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { cache } from 'react';
import { pickProducts } from '@/lib/data/collections';
import { onContentChange } from '@/lib/data/content-reload';
import { eachObject } from '@/lib/data/each-object';
import { allProducts, type Summary } from '@/lib/data/listings';
import { namesIn, seedPath } from '@/lib/data/seed';

export type BoardItem = Summary & { sku: string; key: string; category: BoardCategory };
/** The board's Category filter: four groups. */
export type BoardCategory = 'SHOES' | 'CLOTHING' | 'SPORTS' | 'ACCESSORIES';

const categoryOf = (hay: string): BoardCategory =>
  /sport|running|training|football|yoga|outdoor|ski/.test(hay)
    ? 'SPORTS'
    : /shoe|trainer|sneaker|boot|sandal|heel|loafer|slip-on|mule|pump|ballet|flip/.test(hay)
      ? 'SHOES'
      : /bag|accessor|sunglass|jewel|watch|belt|cap|hat|scarf|wallet|glove|earring|necklace|bracelet|ring\b|tie\b/.test(
            hay,
          )
        ? 'ACCESSORIES'
        : 'CLOTHING';
export type Board = {
  id: string;
  path: string;
  title: string;
  description: string | null;
  owner: { name: string; avatar: string | null; href: string | null };
  updated: string | null;
  filters: string[];
  items: BoardItem[];
};

const CONTENT = seedPath();
const BOARD = /\/boards\/([A-Za-z0-9]+)/;
const MAX = 65;

type Saved = Omit<Board, 'items'>;
const read = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8')) as T;

let saved: Map<string, Saved> | null = null;
function savedBoards() {
  if (!saved) {
    saved = new Map();
    const dir = path.join(CONTENT, 'boards');
    for (const f of namesIn(dir))
      if (f.endsWith('.json')) {
        const b = read<Saved>(path.join(dir, f));
        saved.set(b.id, b);
      }
  }
  return saved;
}

type LinkedBoard = { title: string | null; shop: 'women' | 'men' };
let linked: Map<string, LinkedBoard> | null = null;
onContentChange('boards', () => {
  saved = null;
  linked = null;
});
function noteBoard(boards: Map<string, LinkedBoard>, { href, title }: Record<string, unknown>, shop: 'women' | 'men') {
  const id = typeof href === 'string' ? href.match(BOARD)?.[1] : undefined;
  if (!id) return;
  const name = typeof title === 'string' && title ? title : null;
  const had = boards.get(id);
  if (!had || (!had.title && name)) boards.set(id, { title: name, shop: had?.shop ?? shop });
}
function linkedBoards() {
  if (!linked) {
    const boards = new Map<string, LinkedBoard>();
    linked = boards;
    for (const dir of ['landing', 'home'])
      for (const f of namesIn(path.join(CONTENT, dir)))
        if (f.endsWith('.json')) {
          const shop = f.startsWith('men') ? 'men' : 'women';
          eachObject(read(path.join(CONTENT, dir, f)), (o) => noteBoard(boards, o, shop));
        }
  }
  return linked;
}

/** Whether this project has a page for a board id. */
export const hasBoard = (id: string) => savedBoards().has(id) || linkedBoards().has(id);

const itemKey = (sku: string) => `ern:content::basic-product:${sku}`;
const skuOf = (slug: string) => (slug.match(/([a-z0-9]{9}-[a-z0-9]{3})$/)?.[1] ?? slug).toUpperCase();

function readBoard(id: string): Board | null {
  const own = savedBoards().get(id);
  const link = linkedBoards().get(id);
  if (!own && !link) return null;
  const model = own ?? [...savedBoards().values()][0];
  const info: Saved = own ?? {
    id,
    path: `/boards/${id}/`,
    title: link?.title ?? 'Board',
    description: null,
    owner: model!.owner,
    updated: model!.updated,
    filters: model!.filters,
  };
  const items = pickProducts(id, info.title, link?.shop ?? 'women', MAX).map((p) => {
    const sku = skuOf(p.slug);
    return { ...p, sku, key: itemKey(sku), category: categoryOf(p.hay) };
  });
  return { ...info, items };
}

/** The board id in an address ("https://www.brand.example/boards/<id>/"), or null. */
export const boardId = (href: string): string | null =>
  new URL(href, 'https://www.brand.example').pathname.match(/^\/boards\/([A-Za-z0-9]+)\/?$/)?.[1] ?? null;

/**
 * The signed-in visitor's Favourites board ("/boards/favorites/", "See more"
 * on the wish list): their hearted products, in the order given (newest first).
 * The list lives in the browser, so the page carries it in its address (?p=…).
 */
export function favouritesBoard(paths: string[]): Board {
  const bySlug = new Map(allProducts().map((p) => [p.slug, p]));
  const items = paths
    .map((p) => bySlug.get(p.replace(/^\//, '').replace(/\.html$/, '')))
    .filter((p): p is Summary => !!p)
    .map((p) => {
      const sku = skuOf(p.slug);
      return { ...p, sku, key: itemKey(sku), category: categoryOf(p.hay) };
    });
  return {
    id: 'favorites',
    path: '/boards/favorites/',
    title: 'Favourites',
    description: null,
    owner: { name: 'You', avatar: null, href: '/myprofile/' },
    updated: items.length ? 'Updated today' : null,
    filters: ['Availability', 'Offers'],
    items,
  };
}

/** readBoard, read once per request (React cache). */
export const getBoard = cache(readBoard);
