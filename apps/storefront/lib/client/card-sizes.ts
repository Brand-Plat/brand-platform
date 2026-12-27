import type { CardSizes } from '@/app/api/card-sizes/route';
import { LONGEST_WAIT_MS } from '@/lib/client/longest-wait';
import { cardSizesHref } from '@/lib/utils/paths';

export const unreachable = (name: string) =>
  `We can’t load the sizes of ${name} right now. Check your connection and try again.`;

const hasSizes = (body: CardSizes | null): body is CardSizes =>
  typeof body?.path === 'string' && Array.isArray(body.sizes) && body.sizes.length > 0;

/** A product's sizes: 'none' when the shop has none to offer, 'unreachable' when it could not be asked. */
export async function fetchCardSizes(href: string): Promise<CardSizes | 'none' | 'unreachable'> {
  try {
    const answer = await fetch(cardSizesHref(new URL(href, window.location.href).pathname), {
      signal: AbortSignal.timeout(LONGEST_WAIT_MS),
    });
    if (answer.status >= 500) return 'unreachable';
    if (!answer.ok) return 'none';
    const body = (await answer.json()) as CardSizes | null;
    return hasSizes(body) ? body : 'none';
  } catch {
    return 'unreachable';
  }
}
