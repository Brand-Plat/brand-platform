'use client';

import { type ReactNode, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@/components/icons/icon';
import { Body } from '@/components/ui/listing-filters/body';
import { Toggle } from '@/components/ui/listing-filters/rows';
import { clone, SORT_ID, same } from '@/components/ui/listing-filters/state';
import { useModal } from '@/lib/hooks/use-modal';
import { usePresence } from '@/lib/hooks/use-presence';
import { type FilterButton, type Selection, SORTS } from '@/lib/utils/filter-query';

function Sheet({
  open,
  title,
  onClose,
  back = false,
  short = false,
  foot,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  back?: boolean;
  short?: boolean;
  foot: ReactNode;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const { mounted, shown } = usePresence(open);
  useModal(panel, mounted && open, onClose);
  if (!mounted) return null;
  return createPortal(
    <div className="drawer" data-shown={shown || undefined}>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: the dimmed page only repeats the Close button and Escape (useModal). */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes the panel from the keyboard (useModal). */}
      <div className="dialog__dim" onClick={onClose} />
      <div
        ref={panel}
        tabIndex={-1}
        className={`filter-sheet${short ? ' filter-sheet--short' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="filter-sheet__head">
          <h2>{title}</h2>
          <button type="button" aria-label={back ? 'Back' : 'Close'} onClick={onClose}>
            <Icon name={back ? 'arrowLeft' : 'close'} />
          </button>
        </div>
        <div className="filter-sheet__body">{children}</div>
        <div className="filter-sheet__foot">{foot}</div>
      </div>
    </div>,
    document.body,
  );
}

const Done = ({
  disabled = false,
  onClick,
  children,
}: {
  disabled?: boolean;
  onClick: () => void;
  children: string;
}) => (
  <button className="pill pill--plain" type="button" disabled={disabled} onClick={onClick}>
    {children}
  </button>
);

type SheetProps = {
  open: boolean;
  draft: Selection;
  onDraft: (s: Selection) => void;
  onClose: () => void;
  onDone: () => void;
};

/** One filter (null: the order). Colours are pills when it's opened from its own button. */
export function FilterSheet({
  button,
  draft,
  onDraft,
  done,
  onDone,
  unchanged = false,
  ...sheet
}: SheetProps & {
  button: FilterButton | null;
  done: string;
  unchanged?: boolean;
  back?: boolean;
}) {
  const short = !sheet.back && !button?.facets.some((f) => f.key === 'brands');
  return (
    <Sheet
      {...sheet}
      short={short}
      title={button ? button.label : 'Sort by'}
      foot={
        <Done disabled={unchanged} onClick={onDone}>
          {done}
        </Done>
      }
    >
      <Body button={button} sel={draft} onChange={onDraft} pills={!sheet.back} />
    </Sheet>
  );
}

function summaryOf(button: FilterButton | null, sel: Selection): string {
  if (!button) return SORTS.find((s) => s.key === sel.sort)!.label;
  const range = button.facets.find((f) => f.type === 'range');
  if (range) {
    const [low, high] = sel.range[range.key] ?? [range.min, range.max];
    return `${range.unit} ${low} - ${range.unit} ${high}`;
  }
  return button.facets
    .flatMap((f) => (f.type === 'discrete' ? f.options.filter((o) => sel.values[f.key]?.includes(o.key)) : []))
    .map((o) => o.label)
    .join(', ');
}

/** Every filter in a list, each opening over it with a Save of its own; the ways of delivery are switches in the list itself. */
export function AllFiltersSheet({
  buttons,
  draft,
  onDraft,
  onDone,
  ...sheet
}: SheetProps & { buttons: FilterButton[] }) {
  const [one, setOne] = useState<{ id: string; draft: Selection }>({ id: SORT_ID, draft });
  const [oneOpen, setOneOpen] = useState(false);
  const isSwitches = (b: FilterButton) => b.id === 'delivery' && b.facets.every((f) => f.type === 'toggle');
  const rows: (FilterButton | null)[] = [null, ...buttons.filter((b) => !isSwitches(b))];
  const switches = buttons.filter(isSwitches).flatMap((b) => b.facets.filter((f) => f.type === 'toggle'));
  return (
    <>
      <Sheet {...sheet} title="Filter" back foot={<Done onClick={onDone}>Show all results</Done>}>
        <ul className="filter-list" role="list">
          {rows.map((b) => {
            const id = b?.id ?? SORT_ID;
            const summary = summaryOf(b, draft);
            return (
              <li key={id}>
                <button
                  type="button"
                  aria-expanded={oneOpen && one.id === id}
                  aria-haspopup="dialog"
                  onClick={() => {
                    setOne({ id, draft: clone(draft) });
                    setOneOpen(true);
                  }}
                >
                  <span className="filter-list__name">{b?.label ?? 'Sort by'}</span>
                  {summary && <span className="filter-list__chosen">{summary}</span>}
                  <Icon name="chevronRight" />
                </button>
              </li>
            );
          })}
          {switches.map((f) => (
            <li key={f.key} className="filter-list__toggle">
              <Toggle f={f} sel={draft} onChange={onDraft} />
            </li>
          ))}
        </ul>
      </Sheet>
      <FilterSheet
        open={sheet.open && oneOpen}
        back
        button={buttons.find((b) => b.id === one.id) ?? null}
        draft={one.draft}
        onDraft={(next) => setOne({ ...one, draft: next })}
        onClose={() => setOneOpen(false)}
        done="Save"
        unchanged={same(one.draft, draft)}
        onDone={() => {
          onDraft(one.draft);
          setOneOpen(false);
        }}
      />
    </>
  );
}
