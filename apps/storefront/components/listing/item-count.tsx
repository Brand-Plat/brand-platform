import InfoIcon from '@/components/icons/info-icon';
import CategoryLink from '@/components/listing/category-link';

export default function ItemCount({
  total,
  clear,
  info,
  infoId,
}: {
  total: number;
  clear: string | null;
  info: boolean;
  infoId?: string;
}) {
  return (
    <p className="catalog-count">
      {clear && (
        <CategoryLink className="catalog-count__clear" href={clear} stay>
          Clear all filters
        </CategoryLink>
      )}
      <span data-testid="product-count" aria-live="polite">
        {`${total.toLocaleString('en-GB')} ${total === 1 ? 'item' : 'items'}`}
      </span>
      {info && (
        <button type="button" data-testid={infoId} aria-haspopup="dialog" aria-label="How recommendations work">
          <InfoIcon />
        </button>
      )}
    </p>
  );
}
