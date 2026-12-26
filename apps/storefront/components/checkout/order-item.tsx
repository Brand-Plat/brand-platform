import type { ReactNode } from 'react';
import Price from '@/components/checkout/price';
import type { BagItem } from '@/lib/client/bag';

/** One item of an order: its picture, name, colour, size and quantity. children: what can be done with it. */
export default function OrderItem({ item, children }: { item: BagItem; children?: ReactNode }) {
  return (
    <li className="order-item">
      <img src={item.image} alt="" />
      <div>
        <h3>
          <span className="bag-item__brand">{item.brand}</span>
          <span className="bag-item__name">{item.name}</span>
        </h3>
        <p className="bag-item__facts">
          {item.colour && <span>Colour: {item.colour}</span>}
          <span>Size: {item.size}</span>
          <span>Quantity: {item.quantity}</span>
        </p>
        <Price item={item} />
      </div>
      {children}
    </li>
  );
}
