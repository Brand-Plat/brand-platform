const KEY = 'favourites';
export const FAVOURITES_CHANGED = 'favourites:changed';

type Store = { items: string[]; boards: Record<string, string[]> };

function read(): Store {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Store> | null;
    return {
      items: Array.isArray(s?.items) ? s.items.filter((i) => typeof i === 'string') : [],
      boards: s?.boards && typeof s.boards === 'object' && !Array.isArray(s.boards) ? s.boards : {},
    };
  } catch {
    return { items: [], boards: {} };
  }
}

function write(s: Store) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {}
  window.dispatchEvent(new Event(FAVOURITES_CHANGED));
}

export const isFavourite = (item: string) => read().items.includes(item);

/** Every favourite, newest first (a product's address, "/<slug>.html", or another card's). */
export const favouriteItems = () => read().items;

/** Makes the item a favourite (no change when it already is). */
export function addFavourite(item: string) {
  if (!isFavourite(item)) toggleFavourite(item);
}

/** Adds or removes the item; returns whether it is a favourite now. */
export function toggleFavourite(item: string): boolean {
  const s = read();
  const on = !s.items.includes(item);
  s.items = on ? [item, ...s.items] : s.items.filter((i) => i !== item);
  if (!on) delete s.boards[item];
  write(s);
  return on;
}

export const boardsOf = (item: string) => read().boards[item] ?? [];

export function setBoards(item: string, boards: string[]) {
  const s = read();
  s.boards[item] = boards;
  if (!s.items.includes(item)) s.items.unshift(item);
  write(s);
}
