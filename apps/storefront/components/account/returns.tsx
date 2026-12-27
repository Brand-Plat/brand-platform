'use client';

import { api } from '@repo/api-client';
import { useAction, useList } from '@repo/api-client/react';
import { formatMoney } from '@repo/contracts/money';
import { useEffect, useState } from 'react';
import Field from '@/components/auth/field';
import { Icon } from '@/components/icons/icon';
import { type Line, type Order, returnStatusOf } from '@/lib/client/orders';
import { useMine } from '@/lib/hooks/use-mine';
import { useOrderId, useQueryId } from '@/lib/hooks/use-query-id';
import { dayOf, longDayOf, momentOf } from '@/lib/utils/dates';
import { upTo } from '@/lib/utils/keyed';
import { Go, Nothing, Trouble } from './pieces';

const REASONS = [
  { value: 'TOO_SMALL', name: 'Too small' },
  { value: 'TOO_BIG', name: 'Too big' },
  { value: 'DISLIKE', name: 'I don’t like it on me' },
  { value: 'NOT_AS_IMAGINED', name: 'Not what I imagined' },
  { value: 'VALUE_FOR_MONEY', name: 'Not worth the price' },
  { value: 'DEFECTIVE', name: 'Damaged or faulty' },
  { value: 'WRONG_ARTICLE', name: 'You sent the wrong item' },
  { value: 'DOES_NOT_MATCH_PHOTOS', name: 'Doesn’t match the photos' },
  { value: 'SIZE_CHART_WRONG', name: 'The size chart was wrong' },
  { value: 'DELIVERY_TOO_LATE', name: 'It came too late' },
  { value: 'UNKNOWN', name: 'I’d rather not say' },
];
const OURS = new Set(['DEFECTIVE', 'WRONG_ARTICLE', 'DOES_NOT_MATCH_PHOTOS', 'SIZE_CHART_WRONG', 'DELIVERY_TOO_LATE']);
const reasonName = (value: string) => REASONS.find((r) => r.value === value)?.name ?? 'Another reason';

type Chosen = Record<string, { quantity: number; reason: string }>;

function useReturnable(only: string | null) {
  const { items, problem, refresh } = useList('listMyOrders', {}, { limit: 20 });
  const [orders, setOrders] = useState<Order[] | null>(null);
  const ids = items
    ?.filter((o) => o.status === 'DELIVERED' && (!only || o.orderId === only))
    .map((o) => o.orderId)
    .join();
  useEffect(() => {
    if (ids === undefined) return;
    let stale = false;
    Promise.all(
      ids
        .split(',')
        .filter(Boolean)
        .map((orderId) => api('getMyOrder', { params: { orderId } })),
    )
      .then((all) => !stale && setOrders(all.filter((o) => o.canReturn)))
      .catch(() => !stale && setOrders([]));
    return () => {
      stale = true;
    };
  }, [ids]);
  return { orders, problem: items ? undefined : problem, refresh };
}

const sizeName = (label: string) => (/size/i.test(label) ? label : `Size ${label}`);

function ReturnLine({
  line,
  chosen,
  onChange,
}: {
  line: Line;
  chosen: Chosen[string] | undefined;
  onChange: (next: Chosen[string] | undefined) => void;
}) {
  const id = `return-${line.orderLineId}`;
  return (
    <li className="return-line" data-line={line.orderLineId}>
      <input
        type="checkbox"
        id={id}
        checked={!!chosen}
        onChange={(e) => onChange(e.target.checked ? { quantity: line.quantity, reason: '' } : undefined)}
      />
      <label htmlFor={id}>
        {line.image && <img src={line.image} alt="" />}
        <span>
          <strong>{line.brand}</strong>
          <span>{line.title}</span>
          <span>
            {sizeName(line.sizeLabel)}, {formatMoney(line.lineGross)}
          </span>
        </span>
      </label>
      {chosen && (
        <div className="return-line__why">
          <span className="account-select">
            <select
              aria-label={`Why are you returning ${line.title}?`}
              value={chosen.reason}
              onChange={(e) => onChange({ ...chosen, reason: e.target.value })}
            >
              <option value="" disabled>
                Why are you sending it back?
              </option>
              {REASONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.name}
                </option>
              ))}
            </select>
            <Icon name="chevronDown" className="" />
          </span>
          {line.quantity > 1 && (
            <span className="account-select">
              <select
                aria-label="How many?"
                value={chosen.quantity}
                onChange={(e) => onChange({ ...chosen, quantity: Number(e.target.value) })}
              >
                {upTo(line.quantity).map((place) => (
                  <option key={place} value={place + 1}>
                    {place + 1} of {line.quantity}
                  </option>
                ))}
              </select>
              <Icon name="chevronDown" className="" />
            </span>
          )}
        </div>
      )}
    </li>
  );
}

function ReturnForm({ order }: { order: Order }) {
  const [chosen, setChosen] = useState<Chosen>({});
  const [note, setNote] = useState('');
  const [refused, setRefused] = useState<string | null>(null);
  const create = useAction('createReturn');
  const lines = order.lines.filter((l) => l.status === 'DELIVERED');
  const picked = Object.entries(chosen);
  const submit = async () => {
    if (!picked.length) return setRefused('Choose at least one item.');
    if (picked.some(([, c]) => !c.reason)) return setRefused('Tell us why for each item.');
    setRefused(null);
    const done = await create.run({
      params: { orderId: order.orderId },
      body: {
        lines: picked.map(([orderLineId, { quantity, reason }]) => ({ orderLineId, quantity, reasonCode: reason })),
        ...(note.trim() && { customerNote: note.trim() }),
      },
    });
    if (done) window.location.href = `/returns/your-returns/?return=${done.returnId}`;
  };
  const wrong = refused ?? create.problem?.message;
  return (
    <section className="order-part" data-return-order={order.orderNo}>
      <h2>Order {order.orderNo}</h2>
      {order.returnWindowEndsAt && <p>You can return these until {longDayOf(order.returnWindowEndsAt)}</p>}
      <ul className="return-lines">
        {lines.map((line) => (
          <ReturnLine
            key={line.orderLineId}
            line={line}
            chosen={chosen[line.orderLineId]}
            onChange={(next) =>
              setChosen((all) => {
                const { [line.orderLineId]: _, ...rest } = all;
                return next ? { ...rest, [line.orderLineId]: next } : rest;
              })
            }
          />
        ))}
      </ul>
      {picked.length > 0 && (
        <>
          <Field
            id={`note-${order.orderId}`}
            label="Anything we should know? (optional)"
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <p>
            {picked.some(([, c]) => c.reason && !OURS.has(c.reason))
              ? 'We’ll collect it from your address. Because this isn’t our mistake, the collection fee comes off your refund.'
              : 'We’ll collect it from your address, and it costs you nothing.'}
          </p>
        </>
      )}
      {wrong && (
        <p className="is-error" role="alert">
          {wrong}
        </p>
      )}
      <Go className="pill--key" onClick={submit} disabled={create.busy}>
        {create.busy ? 'One moment' : 'Create return'}
      </Go>
    </section>
  );
}

export function NewReturn() {
  const only = useOrderId();
  const { orders, problem, refresh } = useReturnable(only);
  if (problem) return <Trouble problem={problem} again={refresh} />;
  if (!orders) return <div className="account__reading" />;
  if (!orders.length)
    return (
      <Nothing
        first="Nothing to"
        second="send back"
        action={
          <Go href="/returns/your-returns/" className="pill--key">
            View your returns
          </Go>
        }
      >
        Items can come back up to 14 days after they’re delivered. If yours isn’t here, that time has passed or you’ve
        already returned it.
      </Nothing>
    );
  return orders.map((order) => <ReturnForm key={order.orderId} order={order} />);
}

function ReturnDetail({ returnId }: { returnId: string }) {
  const { data, problem, refresh } = useMine('getMyReturn', { params: { returnId } }, { every: 15_000 });
  if (!data) return problem ? <Trouble problem={problem} again={refresh} /> : <div className="account__reading" />;
  return (
    <article className="order" data-return={data.returnNo} data-status={data.status}>
      <a className="account-link" href="/returns/your-returns/">
        All returns
      </a>
      <header className="order__head">
        <h2>{returnStatusOf(data.status)}</h2>
        <p>
          Return {data.returnNo}. <a href={`/myaccount/orders/?order=${data.orderId}`}>See the order</a>
        </p>
      </header>
      <div className="order__columns">
        <section className="order-part">
          <h2>What’s coming back</h2>
          <ul className="return-lines">
            {data.lines.map((line) => (
              <li key={line.orderLineId} className="return-line">
                <div className="return-line__item">
                  {line.image && <img src={line.image} alt="" />}
                  <span>
                    <strong>{line.title}</strong>
                    <span>
                      {sizeName(line.sizeLabel)}, {line.quantity === 1 ? '1 item' : `${line.quantity} items`}
                    </span>
                    <span>{reasonName(line.reasonCode)}</span>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>
        <div>
          <section className="order-part">
            <h2>Your refund</h2>
            <p>
              {data.refund ? (
                <>
                  <strong>{formatMoney(data.refund.amount)}</strong>{' '}
                  {data.refund.status === 'SUCCEEDED'
                    ? 'has gone back to the wallet you paid with.'
                    : 'goes back to the wallet you paid with.'}
                </>
              ) : (
                'We’ll work it out once we’ve checked your items.'
              )}
            </p>
          </section>
          <section className="order-part">
            <h2>What’s happened so far</h2>
            <ol className="steps">
              {data.timeline.map(({ status, occurredAt }) => (
                <li key={`${status}${occurredAt}`}>
                  <strong>{returnStatusOf(status)}</strong>
                  <span>{momentOf(occurredAt)}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </article>
  );
}

/** Every return, newest first; with ?return=<id>, that one. */
export function ReturnsList() {
  const id = useQueryId('return');
  const { data, problem, refresh } = useMine('listMyReturns', id ? null : {});
  if (id) return <ReturnDetail returnId={id} />;
  if (!data) return problem ? <Trouble problem={problem} again={refresh} /> : <div className="account__reading" />;
  if (!data.items.length)
    return (
      <Nothing
        first="Happy with"
        second="everything?"
        action={
          <Go href="/returns/" className="pill--key">
            Return an item
          </Go>
        }
      >
        You haven’t returned anything yet.
      </Nothing>
    );
  return (
    <ul className="orders" role="list">
      {data.items.map((r) => (
        <li key={r.returnId} data-return={r.returnNo}>
          <div className="orders__words">
            <h2>
              <a href={`/returns/your-returns/?return=${r.returnId}`}>{returnStatusOf(r.status)}</a>
            </h2>
            <p>Asked for {dayOf(r.openedAt)}</p>
            <dl>
              <div>
                <dt>Return number</dt>
                <dd>{r.returnNo}</dd>
              </div>
              <div>
                <dt>From order</dt>
                <dd>{r.orderNo}</dd>
              </div>
              <div>
                <dt>Items</dt>
                <dd>{r.itemCount}</dd>
              </div>
            </dl>
          </div>
        </li>
      ))}
    </ul>
  );
}
