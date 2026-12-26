import Was from '@/components/ui/was';
import type { BagItem } from '@/lib/client/bag';

/** What one of a bag's items costs, with the price it was before a sale; "each" when there are several. */
export default function Price({ item }: { item: Pick<BagItem, 'price' | 'original' | 'quantity'> }) {
  return (
    <p className={`bag-price${item.original ? ' is-sale' : ''}`}>
      <strong>{item.price}</strong>
      {item.original && (
        <s>
          <Was />
          {item.original}
        </s>
      )}
      {item.quantity > 1 && <span>each</span>}
    </p>
  );
}
