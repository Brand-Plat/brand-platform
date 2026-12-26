'use client';

import { type ComponentProps, useEffect, useRef } from 'react';
import { Icon } from '@/components/icons/icon';
import { isFollowing, onFollowsChange, showFollow, toggleFollow } from '@/lib/client/follows';
import { loginUrl } from '@/lib/client/login';
import { signedInHere } from '@/lib/client/session';

/** What goes in a Follow button: a plus, and the tick it becomes once followed (.follow-tick, design-system.css). */
export function FollowIcon() {
  return (
    <>
      <Icon name="plus" />
      <Icon name="tick" className="follow-tick" />
    </>
  );
}

export default function FollowButton({
  name,
  kind = 'creator',
  ...props
}: Omit<ComponentProps<'button'>, 'type' | 'onClick'> & { name: string; kind?: 'creator' | 'brand' | undefined }) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const el = button.current;
    if (!el || !signedInHere()) return;
    const show = () => showFollow(el, name, isFollowing(name));
    show();
    const stop = onFollowsChange(show);
    return () => {
      stop();
      showFollow(el, name, false);
    };
  }, [name]);
  return (
    <button
      {...props}
      ref={button}
      type="button"
      onClick={() => {
        if (!signedInHere()) window.location.href = loginUrl();
        else toggleFollow(name, kind);
      }}
    />
  );
}
