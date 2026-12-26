/** How many things are behind one of the header's icons, on its corner. */
export default function IconCount({ count, testId }: { count: number; testId: string }) {
  if (count === 0) return null;
  return (
    <span className="header-icon__count" data-testid={testId}>
      {count}
    </span>
  );
}

/** "Your bag, 2 Items": what an icon with a count is called. */
export const withCount = (name: string, count: number) =>
  count ? `${name}, ${count} Item${count === 1 ? '' : 's'}` : name;
