const KEY = 'boards';
/** Sent to the window whenever a board is made here. */
export const BOARDS_CHANGED = 'boards:changed';

export function myBoards(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(saved) ? saved.filter((name) => typeof name === 'string') : [];
  } catch {
    return [];
  }
}

export function addMyBoard(name: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify([name, ...myBoards()]));
  } catch {}
  window.dispatchEvent(new Event(BOARDS_CHANGED));
}
