'use client';

import { useAction } from '@repo/api-client/react';
import { formatMoney } from '@repo/contracts/money';
import { useState } from 'react';
import OrderItem from '@/components/checkout/order-item';
import Totals from '@/components/checkout/totals';
import {
  itemsOf,
  methodName,
  type Order,
  placeOf,
  returnStatusOf,
  statusOf,
  stepsOf,
  sumsOf,
} from '@/lib/client/orders';
import { showToast } from '@/lib/client/toast';
import { useMine } from '@/lib/hooks/use-mine';
import { dayOf, hoursOf, longDayOf, momentOf, windowOf } from '@/lib/utils/dates';
import { doneHref } from '@/lib/utils/paths';
import Ask, { Choices } from './ask';
import { Go, Trouble } from './pieces';

const REASONS = [
  { value: 'CHANGED_MIND', name: 'I changed my mind' },
  { value: 'WRONG_ITEM', name: 'I chose the wrong item or size' },
  { value: 'TOO_LONG', name: 'Delivery takes too long' },
  { value: 'OTHER', name: 'Another reason' },
];

const DOCUMENTS: Record<string, string> = { INVOICE: 'Invoice', CREDIT_NOTE: 'Credit note', RECEIPT: 'Receipt' };

function Cancel({ order, onClose }: { order: Order; onClose: () => void }) {
  const [reason, setReason] = useState(REASONS[0]!.value);
  const cancel = useAction('cancelMyOrder');
  const paid = order.status !== 'PENDING_PAYMENT';
  return (
    <Ask
      title="Cancel this order?"
      say={
        paid
          ? 'The whole order is cancelled and your money goes back to the wallet you paid with.'
          : 'Nothing has been paid, so nothing needs to go back.'
      }
      label="Cancel order"
      busy={cancel.busy}
      problem={cancel.problem?.message}
      onClose={onClose}
      onYes={async () => {
        if (!(await cancel.run({ params: { orderId: order.orderId }, body: { reasonCode: reason } }))) return;
        showToast('Order cancelled', undefined, true);
        onClose();
      }}
    >
      <Choices name="reason" label="Why?" options={REASONS} value={reason} onChange={setReason} />
    </Ask>
  );
}

const HOURS = [9, 12, 15];
const LENGTH = 3;
const DAYS_AHEAD = 6;

function times() {
  const options: { value: string; name: string }[] = [];
  for (let ahead = 1; options.length < DAYS_AHEAD * HOURS.length; ahead++) {
    const day = new Date();
    day.setUTCDate(day.getUTCDate() + ahead);
    for (const hour of HOURS) {
      day.setUTCHours(hour - 3, 0, 0, 0);
      const end = new Date(day.getTime() + LENGTH * 3_600_000).toISOString();
      const start = day.toISOString();
      if (day.getUTCDay() !== 0)
        options.push({ value: `${start}|${end}`, name: `${dayOf(start)}, ${hoursOf(start, end)}` });
    }
  }
  return options;
}

function Reschedule({ token, onClose }: { token: string; onClose: () => void }) {
  const [options] = useState(times);
  const [time, setTime] = useState(options[0]!.value);
  const change = useAction('createDeliveryReschedule');
  return (
    <Ask
      title="Choose another time"
      say="We’ll bring your parcel then instead."
      label="Save this time"
      busy={change.busy}
      problem={change.problem?.message}
      onClose={onClose}
      onYes={async () => {
        const [windowStart = '', windowEnd = ''] = time.split('|');
        if (!(await change.run({ body: { token, windowStart, windowEnd } }))) return;
        showToast('Your new delivery time is saved', undefined, true);
        onClose();
      }}
    >
      <Choices name="time" label="Delivery time" options={options} value={time} onChange={setTime} list />
    </Ask>
  );
}

function Delivery({ order }: { order: Order }) {
  const { data } = useMine('getMyDelivery', { params: { orderId: order.orderId } });
  const [moving, setMoving] = useState(false);
  const window = data?.window;
  const over = ['CANCELLED', 'EXPIRED'].includes(order.status);
  return (
    <section className="order-part">
      <h2>{over ? 'Delivery address' : 'Delivery'}</h2>
      {!over && (
        <p>
          <strong>
            {order.delivery?.deliveredAt
              ? `Delivered ${momentOf(order.delivery.deliveredAt)}`
              : window
                ? windowOf(window.startsAt, window.endsAt)
                : '\u00a0'}
          </strong>
        </p>
      )}
      <p>
        {order.address.recipientName}
        <br />
        {placeOf(order.address)}
        <br />
        {order.address.contactPhoneMasked}
      </p>
      {data?.trackingNo && <p>Tracking number {data.trackingNo}</p>}
      {data?.rescheduleToken && (
        <button type="button" className="account-link" onClick={() => setMoving(true)}>
          Choose another time
        </button>
      )}
      {moving && data?.rescheduleToken && <Reschedule token={data.rescheduleToken} onClose={() => setMoving(false)} />}
    </section>
  );
}

function Papers({ orderId }: { orderId: string }) {
  const { data } = useMine('listMyInvoices', { params: { orderId } });
  if (!data?.items.length) return null;
  return (
    <section className="order-part">
      <h2>Invoices</h2>
      <ul>
        {data.items.map(({ documentId, docType, number, linkUrl, total }) => (
          <li key={documentId}>
            {linkUrl ? (
              <a href={linkUrl} target="_blank" rel="noreferrer">
                {DOCUMENTS[docType] ?? 'Document'} {number}
              </a>
            ) : (
              <span>
                {DOCUMENTS[docType] ?? 'Document'} {number}
              </span>
            )}{' '}
            <span>{formatMoney(total)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function OrderDetail({ orderId }: { orderId: string }) {
  const { data: order, problem, refresh } = useMine('getMyOrder', { params: { orderId } }, { every: 15_000 });
  const [cancelling, setCancelling] = useState(false);
  if (!order) return problem ? <Trouble problem={problem} again={refresh} /> : <div className="account__reading" />;
  const steps = stepsOf(order);
  return (
    <article className="order" data-order={order.orderNo} data-status={order.status}>
      <a className="account-link" href="/myaccount/orders/">
        All orders
      </a>
      <header className="order__head">
        <h2>{statusOf(order.status)}</h2>
        <p>
          Order {order.orderNo}, placed {longDayOf(order.placedAt)}
        </p>
        <div className="order__ways">
          {order.status === 'PENDING_PAYMENT' && (
            <Go href={doneHref(order.orderId)} className="pill--key">
              Finish paying
            </Go>
          )}
          {order.canReturn && (
            <Go href={`/returns/?order=${order.orderId}`} className="pill--key">
              Return items
            </Go>
          )}
          {order.canCancel && (
            <button type="button" className="account-link" onClick={() => setCancelling(true)}>
              Cancel order
            </button>
          )}
          <a className="account-link" href={`/myaccount/support/?order=${order.orderId}`}>
            Ask about this order
          </a>
        </div>
      </header>
      <div className="order__columns">
        <section className="order-part">
          <h2>What you ordered</h2>
          <ul className="order-items">
            {itemsOf(order).map((item) => (
              <OrderItem key={item.sku} item={item} />
            ))}
          </ul>
        </section>
        <div>
          <Delivery order={order} />
          <section className="order-part">
            <h2>What’s happened so far</h2>
            <ol className="steps">
              {steps.map(({ name, at }) => (
                <li key={`${name}${at}`}>
                  <strong>{name}</strong>
                  <span>{momentOf(at)}</span>
                </li>
              ))}
            </ol>
          </section>
          {order.returns.length > 0 && (
            <section className="order-part">
              <h2>Returns</h2>
              <ul>
                {order.returns.map((r) => (
                  <li key={r.returnId}>
                    <a href={`/returns/your-returns/?return=${r.returnId}`}>{r.returnNo}</a>{' '}
                    <span>{returnStatusOf(r.status)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <Papers orderId={order.orderId} />
          <section className="order-part">
            <Totals
              sums={sumsOf(order)}
              title={
                order.status === 'PENDING_PAYMENT'
                  ? 'Not paid yet'
                  : order.payment.status !== 'SUCCEEDED'
                    ? 'Not paid'
                    : `Paid with ${methodName(order.payment.method)}`
              }
            />
          </section>
        </div>
      </div>
      {cancelling && <Cancel order={order} onClose={() => setCancelling(false)} />}
    </article>
  );
}
