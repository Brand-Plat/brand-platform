'use client';

import { useRef, useState } from 'react';
import { FilterButtonParts, filterButtonClass } from '@/components/listing/filter-button';
import { Popover } from '@/components/ui/listing-filters/popover';
import { type ClosetMatchable, matches, offered } from '@/lib/utils/closet-filters';
import { type FilterButton, type Selection, selectedCount } from '@/lib/utils/filter-query';

const SORT = 'sort';
const KIND = 'product_groups';

export default function ClosetFilterRow({
  filters,
  items,
  applied,
  onApply,
}: {
  filters: FilterButton[];
  items: ClosetMatchable[];
  applied: Selection;
  onApply: (sel: Selection) => void;
}) {
  const [draft, setDraft] = useState<Selection>(applied);
  const [open, setOpen] = useState<{ id: string; anchor: DOMRect } | null>(null);
  const buttons = useRef<Record<string, HTMLButtonElement | null>>({});
  const draftRef = useRef(draft);
  draftRef.current = draft;

  const close = () => {
    onApply(draftRef.current);
    setOpen(null);
  };
  const toggle = (id: string) => {
    if (open?.id === id) return close();
    const base = open ? draftRef.current : applied;
    if (open) onApply(base);
    setDraft(base);
    setOpen({ id, anchor: buttons.current[id]!.getBoundingClientRect() });
  };

  const current = open ? draft : applied;
  const openButton = open && open.id !== SORT ? filters.find((b) => b.id === open.id) : null;
  const all: { id: string; label: string; button: FilterButton | null }[] = [
    { id: SORT, label: 'Sort by', button: null },
    ...filters.filter((b) => b.id !== KIND).map((b) => ({ id: b.id, label: b.label, button: b })),
  ];
  const kinds = filters.find((b) => b.id === KIND)?.facets[0];
  const chosen = applied.values[KIND] ?? [];
  const others = items.filter((item) => matches(item, applied, [KIND]));
  const choose = (kind: string | null) => {
    setOpen(null);
    onApply({ ...applied, values: { ...applied.values, [KIND]: kind ? [kind] : [] } });
  };
  return (
    <>
      <div data-testid="filters-list" className="closet-filters">
        {kinds?.type === 'discrete' && (
          <div className="closet-kinds" role="group" aria-label={kinds.label}>
            {[{ key: null, label: 'Everything' }, ...kinds.options].map(({ key, label }) => (
              <button
                key={label}
                type="button"
                aria-pressed={key ? chosen.includes(key) : chosen.length === 0}
                onClick={() => choose(key)}
              >
                {label}{' '}
                <span>{key ? others.filter((item) => item.values[KIND]?.includes(key)).length : others.length}</span>
              </button>
            ))}
          </div>
        )}
        {all.map(({ id, label, button }) => {
          const n = button ? selectedCount(button, current) : 0;
          const on = button ? n > 0 : current.sort !== 'POPULARITY';
          const isOpen = open?.id === id;
          return (
            <div key={id} className="catalog-filter" data-filter-id={id}>
              <button
                ref={(el) => {
                  buttons.current[id] = el;
                }}
                className={filterButtonClass(on)}
                type="button"
                data-test-id="filter-button"
                aria-haspopup="dialog"
                aria-expanded={isOpen}
                {...(isOpen
                  ? { 'aria-controls': button ? `filter-popover-${id}` : 'collection_view_sort-dropdown' }
                  : {})}
                aria-label={!button ? 'Sort by' : n ? `${label} Filter, ${n} selected` : `filter by ${label}`}
                onClick={() => toggle(id)}
              >
                <FilterButtonParts label={label} count={n} open={isOpen} />
              </button>
            </div>
          );
        })}
      </div>
      {open && (openButton || open.id === SORT) && (
        <Popover
          key={open.id}
          id={openButton ? `filter-popover-${open.id}` : 'collection_view_sort-dropdown'}
          button={openButton ? offered(openButton, items, draft) : null}
          anchor={open.anchor}
          draft={draft}
          applied={applied}
          onDraft={setDraft}
          onSave={close}
          onClose={close}
        />
      )}
    </>
  );
}
