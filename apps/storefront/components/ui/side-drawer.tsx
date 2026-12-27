'use client';

import { type ReactNode, type RefObject, useRef } from 'react';
import { createPortal } from 'react-dom';
import RoundButton from '@/components/ui/round-button';
import { useModal } from '@/lib/hooks/use-modal';
import { usePresence } from '@/lib/hooks/use-presence';

/** A drawer's first row: its heading, and the × that closes it. */
export function DrawerHead({ id, title, onClose }: { id?: string; title: ReactNode; onClose: () => void }) {
  return (
    <div className="drawer__head">
      <h2 id={id} className="drawer__title">
        {title}
      </h2>
      <RoundButton icon="close" label="Close" onClick={onClose} />
    </div>
  );
}

/**
 * A panel from the right over the dimmed page; on phones a sheet from the
 * bottom (.drawer, pieces.css). Its content scrolls inside it.
 */
export default function SideDrawer({
  open,
  onClose,
  id,
  label,
  labelledBy,
  width,
  tall = false,
  returnFocus,
  className = '',
  children,
}: {
  open: boolean;
  onClose: () => void;
  id: string;
  label?: string;
  labelledBy?: string;
  width: number;
  tall?: boolean;
  returnFocus?: RefObject<HTMLElement | null>;
  className?: string;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const { mounted, shown } = usePresence(open);
  useModal(panel, mounted && open, onClose, returnFocus);
  if (!mounted || typeof document === 'undefined') return null;
  return createPortal(
    <div className={`drawer${tall ? ' drawer--tall' : ''}`} data-shown={shown || undefined}>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: the dimmed page only repeats the Close button and Escape (useModal). */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes the panel from the keyboard (useModal). */}
      <div className="dialog__dim" onClick={onClose} />
      <div
        ref={panel}
        id={id}
        tabIndex={-1}
        className={`drawer__panel ${className}`.trim()}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        aria-labelledby={labelledBy}
        style={{ ['--drawer-width' as string]: `${width}px` }}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}
