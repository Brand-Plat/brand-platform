'use client';

import { useRef, useState } from 'react';
import { FilterButtonParts, filterButtonClass } from '@/components/listing/filter-button';
import { Popover } from '@/components/ui/listing-filters/popover';
import { type ClosetMatchable, matches, offered } from '@/lib/utils/closet-filters';
import { type FilterButton, type Selection, selectedCount } from '@/lib/utils/filter-query';

const SORT = 'sort';
const KIND = 'product_groups';

type Choice = { id: string; label: string; button: FilterButton | null };

function Kinds({
  label,
  options,
  items,
  applied,
  onChoose,
}: {
  label: string;
  options: { key: string; label: string }[];
  items: ClosetMatchable[];
  applied: Selection;
  onChoose: (kind: string | null) => void;
}) {
  const chosen = applied.values[KIND] ?? [];
  const others = items.filter((item) => matches(item, applied, [KIND]));
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset never gets narrower than its content, which a div does.
    <div className="closet-kinds" role="group" aria-label={label}>
      {[{ key: null, label: 'Everything' }, ...options].map((kind) => (
        <button
          key={kind.label}
          type="button"
          aria-pressed={kind.key ? chosen.includes(kind.key) : chosen.length === 0}
          onClick={() => onChoose(kind.key)}
        >
          {kind.label} <span>{others.filter((item) => !kind.key || item.values[KIND]?.includes(kind.key)).length}</span>
        </button>
      ))}
    </div>
  );
}

const popoverIdOf = (button: FilterButton | null) =>
  button ? `filter-popover-${button.id}` : 'collection_view_sort-dropdown';

function FilterChip({
  choice: { id, label, button },
  selection,
  open,
  buttonRef,
  onToggle,
}: {
  choice: Choice;
  selection: Selection;
  open: boolean;
  buttonRef: (el: HTMLButtonElement | null) => void;
  onToggle: () => void;
}) {
  const n = button ? selectedCount(button, selection) : 0;
  const on = button ? n > 0 : selection.sort !== 'POPULARITY';
  return (
    <div className="catalog-filter" data-filter-id={id}>
      <button
        ref={buttonRef}
        className={filterButtonClass(on)}
        type="button"
        data-test-id="filter-button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? popoverIdOf(button) : undefined}
        aria-label={!button ? 'Sort by' : n ? `${label} Filter, ${n} selected` : `filter by ${label}`}
        onClick={onToggle}
      >
        <FilterButtonParts label={label} count={n} open={open} />
      </button>
    </div>
  );
}

function useDraft(applied: Selection, onApply: (sel: Selection) => void) {
  const [draft, setDraft] = useState<Selection>(applied);
  const [open, setOpen] = useState<{ id: string; el: HTMLElement; anchor: DOMRect } | null>(null);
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
    const el = buttons.current[id]!;
    setOpen({ id, el, anchor: el.getBoundingClientRect() });
  };

  return { open, setOpen, draft, setDraft, buttons, toggle, close };
}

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
  const { open, setOpen, draft, setDraft, buttons, toggle, close } = useDraft(applied, onApply);
  const current = open ? draft : applied;
  const openButton = open && open.id !== SORT ? filters.find((b) => b.id === open.id) : null;
  const all: Choice[] = [
    { id: SORT, label: 'Sort by', button: null },
    ...filters.filter((b) => b.id !== KIND).map((b) => ({ id: b.id, label: b.label, button: b })),
  ];
  const kinds = filters.find((b) => b.id === KIND)?.facets[0];
  const choose = (kind: string | null) => {
    setOpen(null);
    onApply({ ...applied, values: { ...applied.values, [KIND]: kind ? [kind] : [] } });
  };
  return (
    <>
      <div data-testid="filters-list" className="closet-filters">
        {kinds?.type === 'discrete' && (
          <Kinds label={kinds.label} options={kinds.options} items={items} applied={applied} onChoose={choose} />
        )}
        {all.map((choice) => (
          <FilterChip
            key={choice.id}
            choice={choice}
            selection={current}
            open={open?.id === choice.id}
            buttonRef={(el) => {
              buttons.current[choice.id] = el;
            }}
            onToggle={() => toggle(choice.id)}
          />
        ))}
      </div>
      {open && (openButton || open.id === SORT) && (
        <Popover
          key={open.id}
          id={popoverIdOf(openButton ?? null)}
          button={openButton ? offered(openButton, items, draft) : null}
          anchor={open.anchor}
          el={open.el}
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
