'use client';

import { type KeyboardEvent, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import BubbleTail from '@/components/ui/bubble-tail';
import { usePresence } from '@/lib/hooks/use-presence';

const ROOM = '(min-width: 768px)';
const LINGER_MS = 300;
const TAIL_INSET = 38;

/** Whether an icon's panel is open. `set` can wait: whatever it was still waiting to do is dropped. */
export function useHeaderPop() {
  const [open, setOpen] = useState(false);
  const timer = useRef(0);
  const set = useCallback((next: boolean, afterMs = 0) => {
    window.clearTimeout(timer.current);
    if (next && !window.matchMedia(ROOM).matches) return;
    if (afterMs) timer.current = window.setTimeout(() => setOpen(next), afterMs);
    else setOpen(next);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return { open, set };
}

function usePanelFocus(mounted: boolean) {
  const panel = useRef<HTMLDivElement>(null);
  const goIn = useRef(false);
  useEffect(() => {
    if (mounted && goIn.current) panel.current?.focus({ preventScroll: true });
    goIn.current = false;
  }, [mounted]);
  const focusPanel = () => {
    if (panel.current) panel.current.focus({ preventScroll: true });
    else goIn.current = true;
  };
  return { panel, focusPanel };
}

/**
 * One of the header's icons: a link to its page, with a panel that opens under
 * it while a mouse is over either. From the keyboard, the down arrow opens the
 * panel and goes into it (Enter too, with `enterOpens`); Escape comes back.
 */
export default function HeaderPop({
  pop: { open, set },
  id,
  href,
  label,
  title,
  icon,
  width,
  testId,
  enterOpens = false,
  className = '',
  children,
}: {
  pop: ReturnType<typeof useHeaderPop>;
  id: string;
  href: string;
  label: string;
  title?: string;
  icon: ReactNode;
  width: number;
  testId: string;
  enterOpens?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const { mounted, shown } = usePresence(open, 200);
  const link = useRef<HTMLAnchorElement>(null);
  const { panel, focusPanel } = usePanelFocus(mounted);

  function onLinkKey(e: KeyboardEvent) {
    if (e.key !== 'ArrowDown' && !(enterOpens && e.key === 'Enter')) return;
    if (!window.matchMedia(ROOM).matches) return;
    e.preventDefault();
    set(true);
    focusPanel();
  }

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a wrapper, not a control; it hears what the mouse and the keyboard do to the links and buttons in it.
    <div
      className="header-pop"
      onPointerEnter={(e) => e.pointerType === 'mouse' && set(true)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && set(false, LINGER_MS)}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) set(false);
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !open) return;
        link.current?.focus();
        set(false);
      }}
    >
      <a
        ref={link}
        href={href}
        className="header-icon"
        data-testid={testId}
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={mounted ? id : undefined}
        onKeyDown={onLinkKey}
      >
        {icon}
      </a>
      {mounted && (
        <div
          ref={panel}
          id={id}
          role="dialog"
          aria-label={title ?? label}
          tabIndex={-1}
          className={`pop header-pop__panel ${className}`.trim()}
          data-shown={shown || undefined}
          style={{ width }}
          onFocus={() => set(true)}
        >
          <BubbleTail x={width - TAIL_INSET} />
          {children}
        </div>
      )}
    </div>
  );
}
