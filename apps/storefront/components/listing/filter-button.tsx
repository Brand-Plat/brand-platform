import ChevronDownIcon from '@/components/icons/chevron-down-icon';

/** How many values of a filter are chosen. */
export function FilterBadge({ count }: { count: number }) {
  return (
    <span className="filter-chip__count" data-testid="count-label" aria-hidden="true">
      {count}
    </span>
  );
}

/** Its classes: a filter with something chosen is filled in. */
export const filterButtonClass = (selected: boolean) => (selected ? 'filter-chip filter-chip--on' : 'filter-chip');

/** What's in it: the name, how many are chosen, and the chevron (up while its pop-up is open). */
export function FilterButtonParts({
  label,
  count,
  open,
}: {
  label: string;
  count?: number | undefined;
  open?: boolean;
}) {
  return (
    <>
      <span>{label}</span>
      {count ? <FilterBadge count={count} /> : null}
      <ChevronDownIcon className="filter-chip__chevron" up={open} />
    </>
  );
}
