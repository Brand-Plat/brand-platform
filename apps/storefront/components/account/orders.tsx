'use client';

import type { Item } from '@repo/api-client';
import { useList } from '@repo/api-client/react';
import { formatMoney } from '@repo/contracts/money';
import { useState } from 'react';
import { statusOf } from '@/lib/client/orders';
import { useMine } from '@/lib/hooks/use-mine';
import { useOrderId } from '@/lib/hooks/use-query-id';
import { longDayOf } from '@/lib/utils/dates';
import OrderDetail from './order-detail';
import { Go, Nothing, Trouble } from './pieces';

type Order = Item<'listMyOrders'>;
const hrefOf = (order: Order) => `/myaccount/orders/?order=${order.orderId}`;

function Pictures({ order }: { order: Order }) {
  if (!order.images.length) return null;
  return (
    <ul className="order-pictures" role="list">
      {order.images.map((image) => (
        <li key={image}>
          <a href={hrefOf(order)} aria-label={`Order ${order.orderNo}`}>
            <img src={image} alt="" />
          </a>
        </li>
      ))}
    </ul>
  );
}

const PAGE = 10;

/** Orders, newest first; with ?order=<id>, that one. */
export function OrdersList() {
  const { items: orders, problem, hasMore, more, refresh } = useList('listMyOrders', {}, { limit: PAGE });
  const id = useOrderId();
  if (id) return <OrderDetail orderId={id} />;
  if (!orders) return problem ? <Trouble problem={problem} again={refresh} /> : <div className="account__reading" />;
  if (!orders.length)
    return (
      <Nothing
        first="You haven’t shopped"
        second="with us yet"
        action={
          <Go href="/women-home" className="pill--key">
            Continue shopping
          </Go>
        }
      >
        Is today the day?
      </Nothing>
    );
  return (
    <>
      <ul className="orders" role="list" data-orders-list="">
        {orders.map((order) => (
          <li key={order.orderId} data-order={order.orderNo}>
            <div className="orders__words">
              <h2>
                <a href={hrefOf(order)}>{statusOf(order.status)}</a>
              </h2>
              <p>Ordered {longDayOf(order.placedAt)}</p>
              <dl>
                <div>
                  <dt>Order number</dt>
                  <dd>{order.orderNo}</dd>
                </div>
                <div>
                  <dt>{order.lineCount === 1 ? '1 item' : `${order.lineCount} items`}</dt>
                  <dd>{formatMoney(order.total)}</dd>
                </div>
              </dl>
            </div>
            <Pictures order={order} />
          </li>
        ))}
      </ul>
      {hasMore && (
        <button type="button" className="account-link" onClick={more}>
          Show older orders
        </button>
      )}
    </>
  );
}

const NEWS: Record<string, string> = {
  PENDING_PAYMENT: 'your payment is waiting',
  APPROVED: 'we’ve got your order',
  IN_FULFILMENT: 'your order is being packed',
  SHIPPED: 'it’s on its way',
};

/** The overview's panel: the latest order while something is happening with it, or nothing to report. */
export function Welcome({ name }: { name: string }) {
  const { data } = useMine('listMyOrders', { query: { limit: 1 } });
  const latest = data?.items[0];
  const news = latest && NEWS[latest.status];
  return (
    <section className="sky-panel sky-panel--account bitten">
      <div className="sky-panel__words">
        <h1 className="display">
          <span>Hi {name || 'there'},</span> <span>{news ?? 'you’re all caught up'}</span>
        </h1>
        <p>
          {news
            ? `Order ${latest.orderNo} from ${longDayOf(latest.placedAt)}.`
            : 'Your orders, returns and account info are all right here. When we have relevant updates, you will find them here too.'}
        </p>
      </div>
      {news && <Pictures order={latest} />}
      <div className="bite bite--left">
        <Go href={news ? hrefOf(latest) : '/women-home'} className="pill--key">
          {news ? 'View your order' : 'Continue shopping'}
        </Go>
      </div>
    </section>
  );
}

/** Owned items: everything delivered from here. */
export function OwnedItems() {
  const { items: orders } = useList('listMyOrders', {}, { limit: 20 });
  const [failed, setFailed] = useState<string[]>([]);
  if (!orders) return <div className="account__reading" />;
  const owned = [
    ...new Map(
      orders
        .filter((o) => ['DELIVERED', 'CLOSED'].includes(o.status))
        .flatMap((o) => o.images.map((image) => [image, o] as const)),
    ).entries(),
  ].filter(([image]) => !failed.includes(image));
  if (!owned.length)
    return (
      <Nothing
        first="You haven’t bought"
        second="anything yet"
        action={
          <Go href="/women-home" className="pill--key">
            Start exploring
          </Go>
        }
      >
        Items you own will show up here.
      </Nothing>
    );
  return (
    <ul className="owned" role="list">
      {owned.map(([image, order]) => (
        <li key={image}>
          <a href={hrefOf(order)}>
            <img src={image} alt="" onError={() => setFailed((f) => [...f, image])} />
            <span>Order {order.orderNo}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
