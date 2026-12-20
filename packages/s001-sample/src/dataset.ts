// The fixed, seeded, synthetic offer catalogue both arms load and the load generator sends (S-001 plan (2)).
import type { Money } from './contracts.js';

export const DATASET_SEED = 20261220;
export const DATASET_SIZE = 500;
const DATASET_EPOCH_MS = Date.UTC(2026, 11, 20);

export interface Offer {
  offerId: string;
  unitPrice: Money;
}

/** mulberry32: a small deterministic generator; the same seed always gives the same sequence. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** A UUIDv7 string (RFC 9562) from a millisecond timestamp and ten random bytes. */
export function uuidV7From(ms: number, random: readonly number[]): string {
  const bytes = new Uint8Array(16);
  let time = ms;
  for (let i = 5; i >= 0; i -= 1) {
    bytes[i] = time % 256;
    time = Math.floor(time / 256);
  }
  for (let i = 0; i < 10; i += 1) bytes[i + 6] = (random[i] ?? 0) & 0xff;
  bytes[6] = 0x70 | ((bytes[6] ?? 0) & 0x0f);
  bytes[8] = 0x80 | ((bytes[8] ?? 0) & 0x3f);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** The synthetic catalogue: UUIDv7 offer ids and prices from 50.00 to 5,000.00 ETB in whole birr. */
export function buildCatalogue(seed: number, size = DATASET_SIZE): Offer[] {
  const next = seededRandom(seed);
  return Array.from({ length: size }, (_, i) => {
    const random = Array.from({ length: 10 }, () => Math.floor(next() * 256));
    const birr = 50 + Math.floor(next() * 4951);
    return {
      offerId: uuidV7From(DATASET_EPOCH_MS + i, random),
      unitPrice: { amountMinor: birr * 100, currency: 'ETB' },
    };
  });
}
