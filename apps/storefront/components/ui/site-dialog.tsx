'use client';

import { type CSSProperties, type ReactNode, type RefObject, useRef } from 'react';
import { createPortal } from 'react-dom';
import RoundButton from '@/components/ui/round-button';
import { useModal } from '@/lib/hooks/use-modal';
import { usePresence } from '@/lib/hooks/use-presence';

/**
 * A dialog over the dimmed page (.dialog, pieces.css). Where it wouldn't fit
 * beside its margins it fills the screen and slides up instead: wide ones
 * below 1024px, standard ones below 768px, compact ones below 480px.
 */
export default function SiteDialog({
  open,
  onClose,
  size = 'standard',
  label,
  labelledBy,
  closeLabel = 'Close',
  bodyClass = '',
  bodyStyle,
  footer,
  raw = false,
  returnFocus,
  children,
}: {
  open: boolean;
  onClose: () => void;
  size?: 'wide' | 'standard' | 'compact';
  label?: string;
  labelledBy?: string;
  closeLabel?: string;
  bodyClass?: string;
  bodyStyle?: CSSProperties;
  footer?: ReactNode;
  raw?: boolean;
  returnFocus?: RefObject<HTMLElement | null> | undefined;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const { mounted, shown } = usePresence(open);
  useModal(panel, mounted && open, onClose, returnFocus);
  if (!mounted || typeof document === 'undefined') return null;
  return createPortal(
    <div className={`dialog dialog--${size}`} data-shown={shown || undefined}>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: the dimmed page only repeats the Close button and Escape (useModal). */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes the panel from the keyboard (useModal). */}
      <div className="dialog__dim" onClick={onClose} />
      <div
        ref={panel}
        tabIndex={-1}
        className="dialog__panel"
        role="dialog"
        aria-modal="true"
        aria-label={label}
        aria-labelledby={labelledBy}
      >
        {raw ? (
          children
        ) : (
          <div className={`dialog__body ${bodyClass}`.trim()} style={bodyStyle}>
            {children}
          </div>
        )}
        {footer && <div className="dialog__foot">{footer}</div>}
        <RoundButton icon="close" label={closeLabel} className="dialog__close" onClick={onClose} />
      </div>
    </div>,
    document.body,
  );
}
