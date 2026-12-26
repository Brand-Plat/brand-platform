'use client';

import { useAction } from '@repo/api-client/react';
import { showToast } from '@/lib/client/toast';
import { useMine } from '@/lib/hooks/use-mine';
import { Trouble } from './pieces';

const CHOICES = [
  {
    channel: 'SMS',
    category: 'TRANSACTIONAL',
    name: 'About your orders',
    text: 'SMS when an order is confirmed, on its way, delivered or refunded. These always come, so you never miss a parcel.',
  },
  {
    channel: 'SMS',
    category: 'MARKETING',
    name: 'News and offers by SMS',
    text: 'New arrivals, sales and price drops on things you love.',
  },
  {
    channel: 'EMAIL',
    category: 'MARKETING',
    name: 'News and offers by email',
    text: 'Outfits, stories and new brands, for a slower read. Add your email address in Personal details first.',
  },
];

/** What to hear about, and how. Each change is saved at once. */
export default function MessageChoices() {
  const { data, problem, refresh } = useMine('getNotificationPreferences');
  const save = useAction('setNotificationPreferences');
  if (!data) return problem ? <Trouble problem={problem} again={refresh} /> : <div className="account__reading" />;
  const isOn = (channel: string, category: string) =>
    data.items.find((i) => i.channel === channel && i.category === category)?.enabled ?? false;
  const change = async (channel: string, category: string, enabled: boolean) => {
    const done = await save.run({ body: { items: [{ channel, category, enabled }] } });
    showToast(done ? 'Saved' : 'We couldn’t save that. Try again.', undefined, !!done);
  };
  return (
    <ul className="topics" role="list">
      {CHOICES.map(({ channel, category, name, text }) => {
        const id = `${channel}-${category}`.toLowerCase();
        const fixed = category === 'TRANSACTIONAL';
        return (
          <li key={id}>
            <label htmlFor={id}>{name}</label>
            <input
              type="checkbox"
              // biome-ignore lint/a11y/useAriaPropsForRole: a native checkbox gives its own state, and ARIA in HTML says not to add aria-checked to it
              role="switch"
              className="switch"
              id={id}
              aria-describedby={`${id}-about`}
              checked={isOn(channel, category)}
              disabled={fixed || save.busy}
              onChange={(e) => change(channel, category, e.target.checked)}
            />
            <p id={`${id}-about`}>{text}</p>
          </li>
        );
      })}
    </ul>
  );
}
