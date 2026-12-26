const BLOCKS = 20;

/** The way to free delivery as a row of blocks, filled as far as the bag has come (0 to 1). */
export default function DeliveryBlocks({ done }: { done: number }) {
  const full = Math.max(1, Math.floor(done * BLOCKS));
  return (
    <div className="almost-there__blocks" aria-hidden="true">
      {Array.from({ length: BLOCKS }, (_, i) => (
        <span key={i} className={i < full ? 'is-full' : undefined} />
      ))}
    </div>
  );
}
