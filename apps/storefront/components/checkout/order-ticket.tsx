'use client';

import { useEffect, useRef, useState } from 'react';
import Ticket from '@/components/scenes/ticket/ticket';
import { arrivalOf, type Order } from '@/lib/client/orders';

/** The thank-you's ticket: who ordered, the order's number, and where and when it arrives. As wide as its place allows. The only place on the page with the order's number, so its words can be read out and copied. */
export default function OrderTicket({ order }: { order: Order }) {
  const place = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => setWidth(Math.min(741, Math.floor(entry!.contentRect.width))));
    watch.observe(place.current!);
    return () => watch.disconnect();
  }, []);
  const { address, orderNo } = order;
  return (
    <div className="ticket-place" ref={place}>
      {width > 0 && (
        <Ticket
          width={width}
          words={{
            top: ['Brand', `Order ${orderNo}`],
            name: address.recipientName,
            foot: [address.subCity, arrivalOf(order) ?? ''].filter(Boolean),
            number: orderNo,
          }}
        />
      )}
    </div>
  );
}
