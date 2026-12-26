import type { ReactNode } from 'react';

/** What a landing page's content says about a block: its id for links to it, and its hints (NO_CTA hides a banner's button). */
export type Frame = { id: string | null; entityId: string; hints: string; className?: string };

/** One section of a home page's feed, or, with a `frame`, one block of a landing page. `roomy`: with more space above it. */
export default function TileFrame({
  frame,
  roomy = false,
  children,
}: {
  frame?: Frame | undefined;
  roomy?: boolean | undefined;
  children: ReactNode;
}) {
  if (frame)
    return (
      <div id={frame.id ?? undefined} data-entity-id={frame.entityId}>
        {children}
      </div>
    );
  return <div className={roomy ? 'feed__tile feed__tile--roomy' : 'feed__tile'}>{children}</div>;
}
