import type { Answer } from '@repo/api-client';

export type Session = Answer<'createCheckoutSession'>;
export type Window = { startsAt: string; endsAt: string };
type Choice = { addressId?: string; window?: Window | undefined; method?: string };

const KEY = 'checkout';

export function chosen(): Choice {
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? 'null') as Choice | null) ?? {};
  } catch {
    return {};
  }
}

export function choose(choice: Choice) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...chosen(), ...choice }));
  } catch {}
}

export function forgetChoices() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}
