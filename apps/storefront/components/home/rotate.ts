import type { FeedTile } from './types';

const LEAD = new Set<FeedTile['type']>(['product-carousel', 'get-the-look', 'story-carousel', 'outfit-inspiration']);
const ROTATING = new Set<FeedTile['type']>(['showstopper', 'statement-entry-point']);
const FIRST_VISIT_LEAD: FeedTile['type'][] = ['outfit-inspiration', 'get-the-look', 'story-carousel'];
const PERSONAL_PLACES = 3;

const personal = (tile: FeedTile) => tile.type === 'product-carousel';

function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/**
 * The feed's order for one visit. `random` gives the same numbers for the whole
 * visit; `personalised` is false on a visitor's very first visit.
 */
export function orderForVisit(tiles: readonly FeedTile[], random: () => number, personalised: boolean): FeedTile[] {
  let leadEnd = 0;
  while (leadEnd < tiles.length && LEAD.has(tiles[leadEnd]!.type)) leadEnd++;
  const lead = tiles.slice(0, leadEnd);
  const rest = tiles.slice(leadEnd);

  if (!personalised) {
    const firstLead = FIRST_VISIT_LEAD.flatMap((type) => lead.filter((tile) => tile.type === type));
    const others = lead.filter((tile) => !personal(tile) && !firstLead.includes(tile));
    return [...firstLead, ...others, ...rest.filter((tile) => !personal(tile))];
  }
  if (lead.length > 0) return [...shuffled(lead, random), ...rest];

  let top = 0;
  while (top < tiles.length && !ROTATING.has(tiles[top]!.type) && !personal(tiles[top]!)) top++;
  const out: FeedTile[] = tiles.filter((tile) => !personal(tile));
  for (const tile of tiles.filter(personal)) out.splice(top + Math.floor(random() * PERSONAL_PLACES), 0, tile);
  return out;
}

/** The feed for one page load: rotating tiles shuffled among their own slots with `load`. */
export function rotateFeed(tiles: readonly FeedTile[], load: () => number = Math.random): FeedTile[] {
  const moving = shuffled(
    tiles.filter((tile) => ROTATING.has(tile.type)),
    load,
  ).map((tile) => (tile.type === 'showstopper' ? { ...tile, products: shuffled(tile.products, load) } : tile));
  let next = 0;
  return tiles.map((tile) => {
    if (ROTATING.has(tile.type)) return moving[next++]!;
    return tile.type === 'creator-row' || tile.type === 'creator-spotlight'
      ? { ...tile, creators: shuffled(tile.creators, load) }
      : tile;
  });
}
