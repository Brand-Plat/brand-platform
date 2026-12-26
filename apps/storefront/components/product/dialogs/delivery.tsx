import { formatMoney } from '@repo/contracts/money';

/** From this price, in birr, delivery costs nothing. */
export const FREE_FROM = 8000;

/** What delivery costs. */
export function DeliveryInfo() {
  return (
    <div className="plain-dialog plain-dialog--short">
      <h2>Delivery</h2>
      <p>
        *Free delivery when you spend {formatMoney(FREE_FROM * 100)} or more. Below that, delivery in Addis Ababa costs
        Br 150 to Br 250, depending on your sub-city.
      </p>
    </div>
  );
}
