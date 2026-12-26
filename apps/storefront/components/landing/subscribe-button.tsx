'use client';

import { Icon } from '@/components/icons/icon';
import PillText from '@/components/ui/pill-text';
import { loginUrl } from '@/lib/client/login';
import { signedInHere } from '@/lib/client/session';

/** The stories newsletter's "Subscribe me": a signed-out visitor signs in first. */
export default function SubscribeButton() {
  return (
    <button
      type="button"
      className="pill pill--key"
      onClick={() => {
        if (!signedInHere()) window.location.href = loginUrl();
      }}
    >
      <PillText>Subscribe me</PillText>
      <span className="pill__arrow">
        <Icon name="plus" />
      </span>
    </button>
  );
}
