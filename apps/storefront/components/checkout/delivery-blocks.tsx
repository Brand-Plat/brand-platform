import { upTo } from '@/lib/utils/keyed';

const BLOCKS = 20;

/** The way to free delivery as a row of blocks, filled as far as the bag has come (0 to 1). */
export default function DeliveryBlocks({ done }: { done: number }) {
  const full = Math.max(1, Math.floor(done * BLOCKS));
  return (
    <div className="almost-there__blocks" aria-hidden="true">
      {upTo(BLOCKS).map((place) => (
        <span key={place} className={place < full ? 'is-full' : undefined} />
      ))}
    </div>
  );
}
