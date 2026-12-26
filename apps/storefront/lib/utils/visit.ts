/** The current visit: "<seed>", or "<seed>.first" for the visitor's very first visit. */
export const VISIT_COOKIE = 'home_visit';
/** Set once a visitor has come: their next visit is no longer their first. */
export const VISITOR_COOKIE = 'home_visitor';
/** The shop home the visitor last opened; "/" sends them back there. */
export const SHOP_COOKIE = 'home_shop';
/** How long a visit lasts after its last home page. */
export const VISIT_SECONDS = 30 * 60;
/** How long the visitor and shop cookies last. */
export const VISITOR_SECONDS = 365 * 24 * 60 * 60;

export type Visit = { seed: number; first: boolean };

/** A new visit's cookie value. */
export function newVisit(first: boolean, random: () => number = Math.random): string {
  return `${Math.floor(random() * 2 ** 31)}${first ? '.first' : ''}`;
}

/** The visit a cookie value names; a missing or broken one is a returning visit with seed 0. */
export function readVisit(value: string | undefined): Visit {
  const [seed, mark] = (value ?? '').split('.');
  const number = Number(seed);
  return { seed: Number.isInteger(number) && number >= 0 ? number : 0, first: mark === 'first' };
}

/** Numbers in [0, 1) that repeat for the same seed (mulberry32). */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
