'use client';

import { useApi } from '@repo/api-client/react';

/** One line above the total, while the team has a campaign scheduled for it. */
export default function CampaignNote() {
  const page = useApi('getCampaignSlot', { params: { slotKey: 'checkout-note' } }).data?.page;
  if (!page) return null;
  return (
    <a className="campaign-note" href={`/p/${page.slug}/`}>
      {page.title}
    </a>
  );
}
