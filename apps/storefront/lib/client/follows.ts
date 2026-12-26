import { showToast } from '@/lib/client/toast';

const KEY = 'follows';
/** Sent to the window whenever the follows change. */
export const FOLLOWS_CHANGED = 'follows-changed';

const FOLLOWING_CREATOR = 'You follow {0} now. Their new outfits show up first.';
const FOLLOWING_BRAND = 'Brand followed. Your account has the whole list.';

/** The names followed (creators and brands), oldest first. */
export function following(): string[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((n): n is string => typeof n === 'string') : [];
  } catch {
    return [];
  }
}

export const isFollowing = (name: string) => following().includes(name);

/** Follows or unfollows `name` (a creator's handle or a brand's name); true when now following. */
export function toggleFollow(name: string, kind: 'creator' | 'brand'): boolean {
  const list = following();
  const now = !list.includes(name);
  const next = now ? [...list, name] : list.filter((n) => n !== name);
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {}
  window.dispatchEvent(new Event(FOLLOWS_CHANGED));
  if (now) showToast(kind === 'creator' ? FOLLOWING_CREATOR.replace('{0}', name) : FOLLOWING_BRAND);
  return now;
}

/** Calls `update` whenever the follows change (here or in another tab); returns the cleanup. */
export function onFollowsChange(update: () => void): () => void {
  const onStorage = (e: StorageEvent) => e.key === KEY && update();
  window.addEventListener(FOLLOWS_CHANGED, update);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(FOLLOWS_CHANGED, update);
    window.removeEventListener('storage', onStorage);
  };
}

/** Shows a Follow button as following or not. Its plus and tick follow aria-pressed. */
export function showFollow(button: HTMLElement, name: string, following: boolean) {
  button.setAttribute('aria-label', `${following ? 'Unfollow' : 'Follow'} ${name}`);
  button.setAttribute('aria-pressed', String(following));
  const label = button.querySelector('.pill__roll') ?? button.querySelector('span');
  if (label) label.textContent = following ? 'Following' : 'Follow';
}
