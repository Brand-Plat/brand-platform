import type { Sums } from '@/lib/client/bag';

/** "Free", what delivery costs, or that it isn't known until there is an address. */
export const deliveryPrice = (price: string | null) =>
  price === null ? 'Added at checkout' : price === 'Br 0' ? 'Free' : price;

/** The sums of a bag or an order. */
export default function Totals({ sums, title }: { sums: Sums; title?: string }) {
  return (
    <div className="totals">
      {title && <h2>{title}</h2>}
      <dl>
        <div data-id="subtotal">
          <dt>Subtotal</dt>
          <dd>{sums.subtotal}</dd>
        </div>
        {sums.discount && (
          <div data-id="discount">
            <dt>Discount</dt>
            <dd>{sums.discount}</dd>
          </div>
        )}
        <div data-id="delivery-price">
          <dt>
            Standard delivery
            {sums.freeFrom && <small>Free for orders from {sums.freeFrom}</small>}
          </dt>
          <dd>{deliveryPrice(sums.delivery)}</dd>
        </div>
        {sums.giftCard && (
          <div data-id="gift-card">
            <dt>Gift card</dt>
            <dd>{sums.giftCard}</dd>
          </div>
        )}
        <div className="totals__total" data-id="total-price">
          <dt>
            Total
            <small>{sums.vat ? `Includes ${sums.vat} VAT` : 'VAT included'}</small>
          </dt>
          <dd>{sums.total}</dd>
        </div>
      </dl>
    </div>
  );
}
