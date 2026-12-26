'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import FilterIcon from '@/components/icons/filter-icon';
import { FilterBadge, FilterButtonParts, filterButtonClass } from '@/components/listing/filter-button';
import { AllFiltersSheet, FilterSheet } from '@/components/ui/listing-filters/phone-sheets';
import { Popover } from '@/components/ui/listing-filters/popover';
import { SORT_ID, same } from '@/components/ui/listing-filters/state';
import SoftLink from '@/components/ui/soft-link';
import { type FilterButton, type Selection, selectedCount, selectionHref } from '@/lib/utils/filter-query';

type Props = {
  buttons: FilterButton[];
  more?: string[];
  quick?: string[];
  selection: Selection;
  base: string;
  path?: string;
  clear?: string | null;
  phone: boolean;
};

const nameOf = (label: string, chosen: number) =>
  chosen ? `${label} Filter, ${chosen} selected` : `filter by ${label}`;

/**
 * A listing's row of filters. On desktop each button opens a pop-up under it
 * with Reset and Save; closing the pop-up any other way keeps the choice too.
 * On phones a button opens a sheet from the bottom, and "Filter" one with all
 * of them. A choice goes into the page's address, which brings the products.
 */
export default function ListingFilters(props: Props) {
  const { buttons, more = [], selection, base, path, phone } = props;
  const router = useRouter();
  const pathname = usePathname();
  const [draft, setDraft] = useState(selection);

  const apply = (chosen: Selection) => {
    if (same(chosen, selection)) return;
    const facets = buttons.flatMap((b) => b.facets);
    const inPath = path !== undefined;
    router.push(selectionHref(path ?? pathname, base, chosen, facets, inPath), { scroll: false });
  };
  const shared = { ...props, more, draft, setDraft, apply };
  return phone ? <PhoneRow {...shared} /> : <DesktopRow {...shared} />;
}

type RowProps = Props & {
  draft: Selection;
  setDraft: (s: Selection) => void;
  apply: (s: Selection) => void;
};

function Chip({
  id,
  label,
  chosen = 0,
  open = false,
  extra = false,
  onClick,
}: {
  id: string;
  label: string;
  chosen?: number;
  open?: boolean;
  extra?: boolean;
  onClick: (button: HTMLButtonElement) => void;
}) {
  return (
    <button
      className={filterButtonClass(chosen > 0)}
      type="button"
      data-filter={id}
      data-more-filter={extra || undefined}
      aria-label={id === SORT_ID ? label : nameOf(label, chosen)}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-controls={open ? `filter-popover-${id}` : undefined}
      onClick={(e) => onClick(e.currentTarget)}
    >
      <FilterButtonParts label={label} count={chosen} open={open} />
    </button>
  );
}

function DesktopRow({ buttons, more = [], selection, draft, setDraft, apply }: RowProps) {
  const [open, setOpen] = useState<{ id: string; el: HTMLElement } | null>(null);
  const [all, setAll] = useState(false);
  const row = useRef<HTMLElement>(null);

  useEffect(() => {
    if (all) row.current?.querySelector<HTMLElement>('[data-more-filter]')?.focus();
  }, [all]);

  const close = () => {
    setOpen(null);
    apply(draft);
  };
  const press = (id: string) => (el: HTMLElement) => {
    if (open) close();
    if (open?.id === id || (open && !same(draft, selection))) return;
    setDraft(selection);
    setOpen({ id, el });
  };
  const chip = (b: FilterButton) => (
    <Chip
      key={b.id}
      id={b.id}
      label={b.label}
      chosen={selectedCount(b, open?.id === b.id ? draft : selection)}
      open={open?.id === b.id}
      extra={more.includes(b.id)}
      onClick={press(b.id)}
    />
  );
  const extra = buttons.filter((b) => more.includes(b.id));
  return (
    <section ref={row} className="filter-row" aria-label="Filters" data-all={all || undefined}>
      <Chip id={SORT_ID} label="Sort by" open={open?.id === SORT_ID} onClick={press(SORT_ID)} />
      {buttons.filter((b) => !more.includes(b.id)).map(chip)}
      {extra.length > 0 &&
        (all ? (
          extra.map(chip)
        ) : (
          <button className="filter-row__all" type="button" onClick={() => setAll(true)}>
            <FilterIcon />
            <span>Show all filters</span>
          </button>
        ))}
      {open && (
        <Popover
          key={open.id}
          id={`filter-popover-${open.id}`}
          button={buttons.find((b) => b.id === open.id) ?? null}
          anchor={open.el.getBoundingClientRect()}
          el={open.el}
          draft={draft}
          applied={selection}
          onDraft={setDraft}
          onSave={close}
          onClose={close}
        />
      )}
    </section>
  );
}

const ALL = 'all';

function PhoneRow({ buttons, quick = [], selection, clear, draft, setDraft, apply }: RowProps) {
  const [sheet, setSheet] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const show = (id: string) => () => {
    setDraft(selection);
    setSheet(id);
    setOpen(true);
  };
  const close = () => setOpen(false);
  const results = () => {
    close();
    apply(draft);
  };
  const chosen = buttons.reduce((n, b) => n + selectedCount(b, selection), 0);
  return (
    <section className="filter-row" aria-label="Filters">
      <button
        className="filter-chip filter-chip--all"
        type="button"
        aria-expanded={open && sheet === ALL}
        aria-haspopup="dialog"
        onClick={show(ALL)}
      >
        <FilterIcon />
        <span>Filter</span>
        {chosen > 0 && <FilterBadge count={chosen} />}
      </button>
      {quick.flatMap((id) => {
        const b = buttons.find((x) => x.id === id);
        return b
          ? [<Chip key={id} id={id} label={b.label} chosen={selectedCount(b, selection)} onClick={show(id)} />]
          : [];
      })}
      {clear && (
        <SoftLink className="filter-row__link" href={clear} soft stay>
          Clear all
        </SoftLink>
      )}
      <AllFiltersSheet
        open={open && sheet === ALL}
        buttons={buttons}
        draft={draft}
        onDraft={setDraft}
        onClose={close}
        onDone={results}
      />
      <FilterSheet
        open={open && sheet !== ALL}
        button={buttons.find((b) => b.id === sheet) ?? null}
        draft={draft}
        onDraft={setDraft}
        onClose={close}
        done="Show all results"
        onDone={results}
      />
    </section>
  );
}
